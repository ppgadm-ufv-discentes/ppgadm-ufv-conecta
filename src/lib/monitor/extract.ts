/**
 * Extração heurística (determinística) de informações de chamadas a partir de páginas oficiais.
 * Tudo o que é extraído aqui vem literalmente do texto da página; nada é inventado.
 */
import * as cheerio from "cheerio";
import { THEMATIC_AREAS } from "@/lib/catalog";
import { collapseWhitespace, fold, truncate } from "@/lib/text";
import { analyzeDeadlines, foldSameLength, type DeadlineAnalysis } from "./dates-extract";

export type PageContent = {
  title: string | null;
  text: string;
  mainText: string;
  links: { text: string; href: string }[];
  lang: string | null;
  listsNearThemes: string[];
};

const MAIN_SELECTORS = [
  ".obj_announcement_full", ".page_announcement", "article", "main", "[role=main]", "#content", ".content", "#main", ".entry-content", ".post", ".page",
];

/** Converte HTML em texto limpo e coleta links e listas temáticas. */
export function parseHtml(html: string, baseUrl: string): PageContent {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe, form, nav, header, footer, .cookie, #cookie, .breadcrumb, .sidebar, aside").remove();
  const lang = ($("html").attr("lang") || "").toLowerCase().slice(0, 2) || null;
  const title =
    collapseWhitespace($(".obj_announcement_full h1, article h1, main h1, h1").first().text()) ||
    collapseWhitespace($('meta[property="og:title"]').attr("content") ?? "") ||
    collapseWhitespace($("title").text()) ||
    null;

  const links: { text: string; href: string }[] = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")!;
    try {
      const abs = new URL(href, baseUrl).toString();
      if (!/^https?:/.test(abs)) return;
      links.push({ text: collapseWhitespace($(el).text()), href: abs });
    } catch {
      /* ignora */
    }
  });

  let mainEl = null as ReturnType<typeof $> | null;
  for (const sel of MAIN_SELECTORS) {
    const el = $(sel).first();
    if (el.length && collapseWhitespace(el.text()).length > 200) {
      mainEl = el;
      break;
    }
  }
  const blockText = (root: ReturnType<typeof $>) => {
    root.find("br").replaceWith("\n");
    root.find("p, li, h1, h2, h3, h4, h5, h6, div, tr, dd, dt").each((_, el) => {
      $(el).append("\n");
    });
    return root
      .text()
      .normalize("NFC")
      .split("\n")
      .map((l) => collapseWhitespace(l))
      .filter(Boolean)
      .join("\n");
  };

  const listsNearThemes: string[] = [];
  const themeHeading = /(temas|t[oó]picos|eixos|tem[aá]ticas|topics|themes|subjects|we (welcome|invite|encourage)|s[aã]o bem-vind|incluindo|including|such as|l[ií]neas tem[aá]ticas|ejes)/i;
  $("p, h2, h3, h4, strong, b").each((_, el) => {
    if (listsNearThemes.length >= 12) return;
    const t = $(el).text();
    if (!themeHeading.test(t)) return;
    const list = $(el).nextAll("ul, ol").first();
    const container = list.length ? list : $(el).parent().nextAll("ul, ol").first();
    container.find("li").each((__, li) => {
      const item = collapseWhitespace($(li).text());
      if (item && item.length <= 220 && listsNearThemes.length < 12) listsNearThemes.push(item);
    });
  });

  const fullText = blockText($("body").length ? $("body") : $.root());
  const mainText = mainEl ? blockText(mainEl) : fullText;
  return { title, text: fullText, mainText, links, lang, listsNearThemes };
}

/* ---------------------------- classificadores ---------------------------- */

export const CFP_RE =
  /(call for (papers|submissions|chapters|abstracts)|special (issue|section)|thematic (issue|section)|chamada (de|para) (artigos|trabalhos|submiss|cap[ií]tulos|propostas|dossi)|chamada p[uú]blica|dossi[eê]|edi[cç][aã]o (especial|tem[aá]tica)|n[uú]mero (especial|tem[aá]tico)|fluxo cont[ií]nuo|submiss[oõ]es abertas|convocat[oó]ria|cap[ií]tulos? de (livro|libro)|colet[aâ]nea|monogr[aá]fico|cfp\b)/i;

export function looksLikeCall(text: string): boolean {
  return CFP_RE.test(text);
}

export function detectCallType(text: string): string {
  const t = fold(text);
  if (/capitulos? (de|para o|para) (livro|libro)|book chapters?|call for chapters/.test(t)) return "capitulo_livro";
  if (/coletanea|edited (book|volume)|obra coletiva/.test(t)) return "coletanea";
  if (/dossie|dossier/.test(t)) return "dossie";
  if (/special (issue|section)|thematic (issue|section)|monografico/.test(t)) return "special_issue";
  if (/edicao (especial|tematica)|numero (especial|tematico)/.test(t)) return "edicao_especial";
  if (/fluxo continuo|rolling (basis|submissions?)|continuous (flow|submissions?)|flujo continuo/.test(t)) return "fluxo_continuo";
  if (/call for papers|chamada|convocatoria|cfp/.test(t)) return "call_for_papers";
  return "outro";
}

export function detectPageLanguage(text: string, htmlLang: string | null): string {
  const sample = " " + fold(text.slice(0, 6000)) + " ";
  const count = (words: string[]) => words.reduce((n, w) => n + (sample.split(` ${w} `).length - 1), 0);
  const pt = count(["nao", "sao", "uma", "tambem", "voce", "pelo", "pela", "sobre", "artigos", "periodico", "submissao"]) + (sample.match(/\w+coes\b/g)?.length ?? 0);
  const en = count(["the", "and", "of", "to", "with", "is", "are", "this", "papers", "journal", "submission"]);
  const es = count(["el", "los", "las", "del", "articulos", "revista", "envio", "tambien", "pueden", "sobre"]) + (sample.match(/\w+ciones\b/g)?.length ?? 0);
  const best = [
    ["pt", pt],
    ["en", en],
    ["es", es],
  ].sort((a, b) => (b[1] as number) - (a[1] as number))[0];
  if ((best[1] as number) < 3 && htmlLang) return htmlLang;
  return best[0] as string;
}

export function detectAcceptedLanguages(text: string): string[] {
  const t = fold(text);
  const found = new Set<string>();
  const re = /(idiomas?|linguas?|languages?|idioma|lenguas?|written in|escritos? em|redigidos? em|submitted in|aceitos? em|accepted in|en (espanol|portugues|ingles))[^.\n]{0,160}/g;
  for (const m of t.matchAll(re)) {
    const s = m[0];
    if (/portugu/.test(s)) found.add("pt");
    if (/ingl|english/.test(s)) found.add("en");
    if (/espanhol|spanish|espanol|castellano/.test(s)) found.add("es");
    if (/frances|french/.test(s)) found.add("fr");
  }
  return [...found];
}

export function detectApc(text: string): { status: "sem_taxa" | "com_taxa" | "nao_informado"; detail: string | null } {
  const t = foldSameLength(text);
  const free = /(nao (ha|havera|cobra|sao cobradas?|e cobrada)[^.]{0,40}(taxa|cobranca|custo)|sem (cobranca de )?(taxas?|custos?)( de (submissao|publicacao|processamento))?|isent[ao] de taxa|free of charge|no (article processing|publication|submission) (charges?|fees?)|does not charge|without (any )?(fees?|charges?)|no apcs?|sin costo|no cobra)/;
  const paid = /(apc|article processing charge|taxa de (publicacao|processamento)|publication fee|open access fee)[^.]{0,80}?((r\$|us\$|usd|eur|€|£|\$)\s?\d[\d.,]*)/;
  const mFree = free.exec(t);
  if (mFree) return { status: "sem_taxa", detail: truncate(text.substr(mFree.index, 160), 160) };
  const mPaid = paid.exec(t);
  if (mPaid) return { status: "com_taxa", detail: truncate(text.substr(mPaid.index, 180), 180) };
  return { status: "nao_informado", detail: null };
}

export function findSubmissionUrl(links: { text: string; href: string }[]): string | null {
  const re = /(submiss|submit|submeter|envie seu|envio de artigos|scholarone|manuscriptcentral|editorialmanager|\/submission|make a submission|fazer uma submiss|enviar artigo|realizar submiss)/i;
  const hit = links.find((l) => re.test(l.text) || re.test(l.href));
  return hit?.href ?? null;
}

export function classifyAreas(title: string, text: string): string[] {
  const ft = " " + fold(title) + " ";
  const fx = " " + fold(text.slice(0, 20000)) + " ";
  const out: { slug: string; score: number }[] = [];
  for (const area of THEMATIC_AREAS) {
    let score = 0;
    for (const term of area.terms) {
      const f = fold(term);
      if (ft.includes(f)) score += 3;
      const n = fx.split(f).length - 1;
      score += Math.min(n, 4);
    }
    if (score >= 3) out.push({ slug: area.slug, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6).map((a) => a.slug);
}

export type LineDef = { slug: string; keywords: string[] };

/** Aderência às linhas de pesquisa do PPGADM, com os termos encontrados (transparência). */
export function lineAdherence(title: string, text: string, lines: LineDef[]) {
  const ft = " " + fold(title) + " ";
  const fx = " " + fold(text.slice(0, 20000)) + " ";
  return lines
    .map((line) => {
      const matched: string[] = [];
      let weighted = 0;
      for (const kw of line.keywords) {
        const f = fold(kw);
        if (!f) continue;
        const inTitle = ft.includes(f);
        const inText = fx.includes(f);
        if (inTitle || inText) matched.push(kw);
        if (inTitle) weighted += 3;
        else if (inText) weighted += 1;
      }
      const score = Math.round(100 * (1 - Math.exp(-weighted / 6)));
      return { line: line.slug, score, matched: matched.slice(0, 12) };
    })
    .sort((a, b) => b.score - a.score);
}

export type ExtractedCall = {
  title: string;
  callType: string;
  pageLanguage: string;
  acceptedLanguages: string[];
  deadline: DeadlineAnalysis;
  apc: ReturnType<typeof detectApc>;
  submissionUrl: string | null;
  themes: string[];
  excerpt: string;
  isCall: boolean;
};

/** Extrai uma chamada de uma página (HTML) ou de um texto já limpo. */
export function extractCall(input: { html?: string; text?: string; url: string; titleHint?: string | null }): ExtractedCall & { page: PageContent } {
  const page: PageContent = input.html
    ? parseHtml(input.html, input.url)
    : { title: input.titleHint ?? null, text: input.text ?? "", mainText: input.text ?? "", links: [], lang: null, listsNearThemes: [] };
  const title = collapseWhitespace(input.titleHint || page.title || "Chamada sem título identificado");
  const body = page.mainText || page.text;
  const lang = detectPageLanguage(body, page.lang);
  const deadline = analyzeDeadlines(body, { preferMonthFirst: false });
  const excerpt = truncate(
    body
      .split("\n")
      .filter((l) => l.length > 60 && !/cookie|javascript|login|senha|password/i.test(l))
      .slice(0, 6)
      .join(" "),
    700,
  );
  return {
    page,
    title,
    callType: detectCallType(title + "\n" + body.slice(0, 3000)),
    pageLanguage: lang,
    acceptedLanguages: detectAcceptedLanguages(body),
    deadline,
    apc: detectApc(body),
    submissionUrl: findSubmissionUrl(page.links),
    themes: page.listsNearThemes.slice(0, 10),
    excerpt,
    isCall: looksLikeCall(title) || looksLikeCall(body.slice(0, 4000)),
  };
}
