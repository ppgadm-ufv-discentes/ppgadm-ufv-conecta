/**
 * Coleta por tipo de fonte (finalidade "concursos"):
 * - html (listing): página oficial de concursos; segue os links de editais/seleções.
 * - html (single): a própria página é o concurso.
 * - rss: feed de notícias/editais.
 * - pci: listagem nacional do PCI Concursos — somente DESCOBERTA; dados ficam como não confirmados
 *   até a equipe vincular o edital oficial (o site esconde os links externos atrás de scripts, que não
 *   são contornados).
 * - querido_diario: API pública do Querido Diário (Open Knowledge Brasil) — diários oficiais municipais.
 * - search: API oficial do Brave Search (requer BRAVE_SEARCH_API_KEY).
 */
import * as cheerio from "cheerio";
import type { sources } from "@/db/schema";
import { addDaysIso, todayIso } from "@/lib/dates";
import { parseFeed } from "@/lib/monitor/feeds";
import { FetchError } from "@/lib/monitor/http";
import { parseHtml } from "@/lib/monitor/extract";
import { sha1 } from "@/lib/text";
import { UF_NAME } from "./catalog";
import { CONCURSO_RE, relevanceScore } from "./classify";
import { readListing } from "./listing";
import { processConcursoCandidate, type ConcursoContext } from "./pipeline";

type SourceRow = typeof sources.$inferSelect;
export type SourceResult = { found: number; created: number; updated: number; errors: number; errorList: { url: string | null; err: unknown }[] };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Itens da listagem nacional do PCI Concursos (estrutura pública da página /concursos/). */
export function parsePciListing(html: string): { title: string; institution: string; url: string; info: string; deadline: string; uf: string | null }[] {
  const $ = cheerio.load(html);
  const out: { title: string; institution: string; url: string; info: string; deadline: string; uf: string | null }[] = [];
  let currentUf: string | null = null;
  $("h2, div.ca").each((_, el) => {
    const $el = $(el);
    if (el.tagName === "h2") {
      const t = $el.text().trim().toUpperCase();
      currentUf = UF_NAME[t] ? t : null;
      return;
    }
    const a = $el.find("a").first();
    const url = a.attr("href");
    if (!url) return;
    const block = $el.parent();
    out.push({
      title: (a.attr("title") || a.text()).trim(),
      institution: a.text().trim(),
      url,
      info: block.find(".cd").text().replace(/\s+/g, " ").trim(),
      deadline: block.find(".ce").text().replace(/\s+/g, " ").trim(),
      uf: currentUf ?? (() => {
        const m = / - ([A-Z]{2})\b/.exec((a.attr("title") || a.text()).trim());
        return m && UF_NAME[m[1]] ? m[1] : null;
      })(),
    });
  });
  return out;
}

/** Datas do campo "inscrições" da listagem do agregador (ex.: "21/12/2026 a04/01/2027", "Reaberto até08/01/2027"). */
export function pciDates(raw: string): { registrationStart?: string | null; registrationEnd?: string | null } {
  const iso = (d: string, m: string, y: string) => {
    const dt = new Date(Date.UTC(+y, +m - 1, +d));
    return dt.getUTCDate() === +d && dt.getUTCMonth() === +m - 1 ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : null;
  };
  const t = raw.replace(/\s+/g, " ");
  // "dd[/mm[/yyyy]] a dd/mm/yyyy"
  const span = /(\d{1,2})(?:\/(\d{1,2}))?(?:\/(\d{4}))?\s*a\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (span) {
    const end = iso(span[4], span[5], span[6]);
    const start = iso(span[1], span[2] ?? span[5], span[3] ?? (span[2] && +span[2] > +span[5] ? String(+span[6] - 1) : span[6]));
    if (end) return { registrationStart: start && start <= end ? start : null, registrationEnd: end };
  }
  const all = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map((m) => iso(m[1], m[2], m[3])).filter((x): x is string => !!x);
  return all.length ? { registrationEnd: all[all.length - 1] } : {};
}

type QdGazette = { territory_name: string; state_code: string; date: string; url: string; excerpts: string[]; txt_url?: string };

export async function processConcursoSource(source: SourceRow, ctx: ConcursoContext & { maxItems: number }): Promise<SourceResult> {
  const result: SourceResult = { found: 0, created: 0, updated: 0, errors: 0, errorList: [] };
  const handle = async (fn: () => Promise<{ created: boolean; updated: boolean }>, url: string | null) => {
    try {
      const r = await fn();
      if (r.created) result.created++;
      if (r.updated) result.updated++;
    } catch (err) {
      result.errors++;
      result.errorList.push({ url, err });
    }
  };
  const extra = source.keywords?.length ? new RegExp(source.keywords.map(escapeRe).join("|"), "i") : null;

  if (source.kind === "pci") {
    const res = await ctx.fetcher.get(source.url);
    const items = parsePciListing(res.body)
      .map((it) => ({ ...it, score: relevanceScore(`${it.title} ${it.info}`).score + (/professor|docente|magist/i.test(`${it.title} ${it.info}`) ? 10 : 0) }))
      .filter((it) => it.score >= 20 && (!extra || extra.test(`${it.title} ${it.info}`)))
      .sort((a, b) => b.score - a.score);
    result.found = items.length;
    for (const it of items.slice(0, ctx.maxItems)) {
      await handle(async () => {
        let html: string | null = null;
        try {
          html = (await ctx.fetcher.get(it.url)).body;
        } catch (e) {
          if (!(e instanceof FetchError)) throw e;
        }
        return processConcursoCandidate(
          {
            url: it.url,
            titleHint: it.title,
            html,
            text: html ? null : `${it.title}\n${it.info}\n${it.deadline}`,
            source,
            aggregator: true,
            hints: { institution: it.institution, uf: it.uf, municipality: /^(prefeitura|c[aâ]mara|saae|instituto de previd[eê]ncia)( municipal)? de /i.test(it.institution) ? it.institution.replace(/^(prefeitura|c[aâ]mara|saae|instituto de previd[eê]ncia)( municipal)? de /i, "") : null, ...pciDates(it.deadline), note: `Informações do agregador: ${it.info}${it.deadline ? ` — ${it.deadline}` : ""}` },
          },
          ctx,
        );
      }, it.url);
    }
    return result;
  }

  if (source.kind === "querido_diario") {
    const since = addDaysIso(todayIso(), -10);
    const api = `https://api.queridodiario.org.br/gazettes?querystring=${encodeURIComponent(source.url)}&published_since=${since}&size=${Math.min(30, ctx.maxItems * 2)}&excerpt_size=700&number_of_excerpts=2&sort_by=descending_date`;
    const data = await ctx.fetcher.getJson<{ gazettes?: QdGazette[] }>(api);
    const gazettes = (data.gazettes ?? []).filter((g) => g.excerpts?.some((e) => /edital|abertura|inscri|processo seletivo|concurso/i.test(e)));
    result.found = gazettes.length;
    for (const g of gazettes.slice(0, ctx.maxItems)) {
      const text = g.excerpts.join("\n\n[…]\n\n");
      await handle(
        () =>
          processConcursoCandidate(
            {
              url: g.url,
              titleHint: `Diário oficial de ${g.territory_name}/${g.state_code} (${g.date.split("-").reverse().join("/")}): concurso ou seleção`,
              text,
              source,
              hints: { uf: g.state_code, municipality: g.territory_name, institution: `Município de ${g.territory_name}`, note: "Trecho de diário oficial municipal (via Querido Diário): confira o edital completo antes de publicar" },
              fingerprintKey: `${g.url}#${sha1(g.excerpts[0] ?? "")}`,
            },
            ctx,
          ),
        g.url,
      );
    }
    return result;
  }

  if (source.kind === "search") {
    const key = process.env.BRAVE_SEARCH_API_KEY;
    if (!key) throw new FetchError("Fonte de busca requer a variável BRAVE_SEARCH_API_KEY, que não está configurada", "http");
    const data = await ctx.fetcher.getJson<{ web?: { results?: { title?: string; url: string; description?: string }[] } }>(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(source.url)}&count=20&freshness=pm`,
      { "X-Subscription-Token": key },
    );
    const results = (data.web?.results ?? []).filter((r) => CONCURSO_RE.test(`${r.title} ${r.description ?? ""}`));
    result.found = results.length;
    for (const r of results.slice(0, ctx.maxItems)) {
      await handle(async () => {
        const page = await ctx.fetcher.get(r.url);
        return processConcursoCandidate({ url: page.finalUrl, titleHint: r.title?.replace(/<[^>]+>/g, "") ?? null, html: page.body, source }, ctx);
      }, r.url);
    }
    return result;
  }

  // html / rss
  const res = await ctx.fetcher.get(source.url, source.kind === "rss" ? { accept: "application/atom+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5" } : {});
  if (source.mode === "single" && source.kind !== "rss") {
    result.found = 1;
    await handle(() => processConcursoCandidate({ url: res.finalUrl, html: res.body, source }, ctx), res.finalUrl);
    return result;
  }
  let items: { title: string; link: string }[];
  if (source.kind === "rss") {
    items = parseFeed(res.body, source.url)
      .filter((i) => CONCURSO_RE.test(`${i.title} ${(i.contentHtml ?? "").slice(0, 2000)}`) || (extra?.test(i.title) ?? false))
      .map((i) => ({ title: i.title, link: i.link }));
  } else {
    const page = parseHtml(res.body, res.finalUrl);
    const opts = { year: Number(todayIso().slice(0, 4)), extra, max: ctx.maxItems };
    const first = readListing(page.links, res.finalUrl, opts);
    items = first.items.map((i) => ({ title: i.title, link: i.link }));
    // Páginas organizadas por ano: abre a pasta do ano corrente e, se houver paginação, a última página
    const ignore = new Set(page.links.map((l) => l.href));
    for (const folder of first.folders) {
      const f1 = await ctx.fetcher.get(folder);
      const l1 = readListing(parseHtml(f1.body, f1.finalUrl).links, f1.finalUrl, { ...opts, max: 60, ignore });
      let all = l1.items;
      if (l1.nextPage) {
        const f2 = await ctx.fetcher.get(l1.nextPage);
        all = [...all, ...readListing(parseHtml(f2.body, f2.finalUrl).links, f2.finalUrl, { ...opts, max: 60, ignore }).items];
      }
      // Mais recentes primeiro, pelo número do edital no rótulo
      const n = (t: string) => Number(/20\d{2}\/(\d{1,4})|(\d{1,4})\/20\d{2}/.exec(t)?.slice(1).find(Boolean) ?? 0);
      items.push(...all.sort((x, y) => n(y.title) - n(x.title)).slice(0, ctx.maxItems));
    }
  }
  // Remove links repetidos e o próprio endereço da listagem
  const seen = new Set<string>([res.finalUrl]);
  items = items.filter((i) => (seen.has(i.link) ? false : (seen.add(i.link), true)));
  result.found = items.length;
  for (const it of items.slice(0, ctx.maxItems)) {
    await handle(async () => {
      const page = await ctx.fetcher.get(it.link);
      return processConcursoCandidate({ url: page.finalUrl, titleHint: it.title, html: page.body, source, aggregator: !source.official }, ctx);
    }, it.link);
  }
  return result;
}
