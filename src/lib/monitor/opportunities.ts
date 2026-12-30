/**
 * Coleta de editais, bolsas e oportunidades em páginas oficiais (agências, UFV, fundações).
 * Itens encontrados entram como "pendente_revisao" — a publicação exige aprovação humana,
 * pois editais variam muito de formato.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { history, opportunities, sources } from "@/db/schema";
import { normalizeUrl, sha1, slugify, truncate } from "@/lib/text";
import { analyzeDeadlines } from "./dates-extract";
import { parseHtml } from "./extract";

export const OPPORTUNITY_RE =
  /(edital|editais|chamada|bolsa|bolsas|fellowship|scholarship|grant|mobilidade|sandu[ií]che|pdse|interc[aâ]mbio|exchange|est[aá]gio|aux[ií]lio|financiamento|funding|coopera[cç][aã]o|programa institucional|visiting|postdoc|p[oó]s-doutorado)/i;

/** Tipo provável da oportunidade. Usa primeiro o título; o corpo só desempata. Sempre revisado por humano. */
export function guessOpportunityKind(title: string, body = ""): string {
  const rules: [string, RegExp][] = [
    ["doutorado-sanduiche", /\bsandu[ií]che\b|\bpdse\b/],
    ["mestrado-doutorado", /\b(mestrado|doutorado)\b[^.]{0,40}\b(acad[eê]mico|para inova|profissional)|sele[cç][aã]o[^.]{0,40}\b(mestrado|doutorado)\b|processo seletivo/],
    ["mobilidade", /\bmobilidade\b/],
    ["intercambio", /\binterc[aâ]mbio\b|\bexchange\b/],
    ["estagio-pesquisa", /\best[aá]gio\b/],
    ["auxilio-eventos", /\baux[ií]lio\b[^.]{0,30}\beventos?\b|apoio a eventos|participa[cç][aã]o em eventos|travel grant/],
    ["cooperacao", /\bcoopera[cç][aã]o\b|\bcooperation\b|parceria internacional/],
    ["curso-internacional", /\bcursos?\b[^.]{0,30}\b(internaciona|exterior|abroad)|summer school|escola de ver[aã]o|winter school/],
    ["financiamento", /\bfinanciamento\b|\buniversal\b|\bfunding\b|\bgrants?\b|\bfomento\b|\bprojetos?\b/],
    ["bolsa", /\bbolsas?\b|\bfellowships?\b|\bscholarships?\b|p[oó]s-doutorado|\bpostdoc/],
  ];
  const t = title.toLowerCase();
  for (const [kind, re] of rules) if (re.test(t)) return kind;
  const b = body.slice(0, 1500).toLowerCase();
  for (const [kind, re] of rules) if (re.test(b)) return kind;
  return "outro";
}

/** Links de navegação que não são oportunidades ("Busca de chamadas", "Todas as chamadas"...). */
export const GENERIC_LINK_RE = /^(busca|buscar|pesquis|todas|ver todas|ver mais|mais|saiba mais|leia mais|acesse|clique|resultados?|encerrad|anteriores|arquivo|home|in[ií]cio)\b/i;

export async function processOpportunityPage(
  source: typeof sources.$inferSelect,
  pageUrl: string,
  html: string,
  titleHint: string | null,
  runId: number | null,
): Promise<{ created: boolean; updated: boolean }> {
  const page = parseHtml(html, pageUrl);
  // O texto do link às vezes é genérico (ex.: "DRI"); nesse caso vale o título da própria página.
  const hint = titleHint?.trim() ?? "";
  const title = (hint.length >= 15 ? hint : page.title || hint) || "Oportunidade";
  if (GENERIC_LINK_RE.test(title)) return { created: false, updated: false };
  const body = page.mainText || page.text;
  const d = analyzeDeadlines(body, { registrationPeriod: true });
  const fingerprint = sha1(normalizeUrl(pageUrl));
  const international = /(international|internacional|exterior|abroad|sandu[ií]che|interc[aâ]mbio|mobilidade internacional)/i.test(title + " " + body.slice(0, 2000));
  const [existing] = await db.select().from(opportunities).where(eq(opportunities.fingerprint, fingerprint));
  const description = truncate(body.split("\n").filter((l) => l.length > 50).slice(0, 4).join(" "), 600);
  if (!existing) {
    const [row] = await db
      .insert(opportunities)
      .values({
        slug: `${slugify(title, 60)}-${fingerprint.slice(0, 6)}`,
        title,
        kind: guessOpportunityKind(title, body),
        funder: source.name,
        description,
        deadline: d.deadline,
        openingDate: d.opening,
        international,
        officialUrl: pageUrl,
        status: "pendente_revisao",
        sourceId: source.id,
        fingerprint,
        lastVerifiedAt: new Date(),
      })
      .returning({ id: opportunities.id });
    await db.insert(history).values({ entity: "opportunity", entityId: row.id, changeType: "criada", newValue: { deadline: d.deadline, deadlineSnippet: d.deadlineSnippet }, runId });
    return { created: true, updated: false };
  }
  const patch: Partial<typeof opportunities.$inferInsert> = { lastVerifiedAt: new Date(), updatedAt: new Date() };
  let updated = false;
  if (d.deadline && d.deadline !== existing.deadline) {
    await db.insert(history).values({ entity: "opportunity", entityId: existing.id, changeType: "prazo_alterado", oldValue: existing.deadline as never, newValue: { deadline: d.deadline, snippet: d.deadlineSnippet }, runId });
    // Itens já publicados voltam para revisão quando o prazo detectado muda
    if (existing.status === "publicado") patch.status = "pendente_revisao";
    patch.deadline = existing.status === "publicado" ? existing.deadline : d.deadline;
    updated = true;
  }
  await db.update(opportunities).set(patch).where(eq(opportunities.id, existing.id));
  return { created: false, updated };
}
