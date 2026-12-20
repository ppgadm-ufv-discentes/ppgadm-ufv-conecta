/**
 * Leitura das páginas de listagem e identificação da instituição responsável.
 * As bancas publicam concursos de muitos órgãos: o nome da banca nunca pode virar o nome da instituição,
 * e páginas de menu, de ano ou de situação não são oportunidades.
 */
import { candidateLinks } from "@/lib/monitor/feeds";
import { CONCURSO_RE, NAV_LINK_RE } from "./classify";

export type ListItem = { title: string; link: string };
type Link = { text: string; href: string };

/** Endereços de página individual de concurso (plataformas usadas pelas bancas e pelo IFMG). */
const DETAIL_RE = /\/(?:informacoes\/\d+|concurso\/(?!20\d{2}\/?$)\d+[-\w]*|edital\/ver\/\d+)\/?$/i;
/** Rótulos que não dizem nada sobre a oportunidade. */
const GENERIC_LABEL_RE = /quantidade de vagas|^(inscri[cç][oõ]es abertas|novos concursos|mais (detalhes|informa[cç][oõ]es)|informa[cç][oõ]es|detalhes( e inscri[cç][aã]o)?|saiba mais|em andamento|acesse|clique aqui)\b/i;
const FILE_RE = /\.(pdf|docx?|odt|ods|xlsx?|zip)($|\?)|\/download\/?$/i;

const path = (u: string) => new URL(u).pathname.replace(/\/+$/, "");
const cleanLabel = (t: string) => (GENERIC_LABEL_RE.test(t.trim()) ? "" : t.trim());

/** Ano de uma pasta ("2026", "Editais 2026", "– Ano 2026"); null quando o rótulo não é uma pasta de ano. */
export function yearFolder(label: string): number | null {
  const m = /^\W*(?:(?:editais|ano|concursos?)\s+(?:de\s+)?)?(20\d{2})\W*$/i.exec(label);
  return m ? Number(m[1]) : null;
}

/** Links de oportunidades de uma listagem e pastas do ano corrente (ou futuro) a abrir em seguida. */
export function readListing(links: Link[], pageUrl: string, opts: { year: number; extra?: RegExp | null; max: number; ignore?: Set<string> }): { items: ListItem[]; folders: string[]; nextPage: string | null } {
  const uniq = (l: ListItem[]) => [...new Map(l.map((i) => [i.link, i])).values()].slice(0, opts.max);
  const details = links.filter((l) => /^https?:/i.test(l.href) && DETAIL_RE.test(l.href.split(/[?#]/)[0]));
  if (details.length) {
    // A mesma página costuma ter vários links: fica o rótulo mais informativo
    const best = new Map<string, string>();
    for (const l of details) if ((best.get(l.href) ?? "").length < cleanLabel(l.text).length || !best.has(l.href)) best.set(l.href, cleanLabel(l.text));
    return { items: uniq([...best].map(([link, title]) => ({ title, link }))), folders: [], nextPage: null };
  }
  const years = links.map((l) => ({ ...l, y: yearFolder(l.text) })).filter((l) => l.y !== null);
  if (years.length) return { items: [], folders: [...new Set(years.filter((l) => l.y! >= opts.year).map((l) => l.href))].slice(0, 2), nextPage: null };

  const pattern = opts.extra ? new RegExp(`${CONCURSO_RE.source}|${opts.extra.source}`, "i") : CONCURSO_RE;
  const here = path(pageUrl);
  const items = candidateLinks(links, pageUrl, pattern, opts.max * 3)
    .filter((l) => {
      const text = l.text.trim();
      if (NAV_LINK_RE.test(text) || FILE_RE.test(l.href) || /^\d*$/.test(text) || opts.ignore?.has(l.href)) return false;
      const p = path(l.href);
      return p !== "" && p !== here;
    })
    .map((l) => ({ title: cleanLabel(l.text), link: l.href }));
  const pages = links.filter((l) => /^\d{1,2}$/.test(l.text.trim()) && /^https?:/i.test(l.href) && path(l.href) === here).sort((a, b) => Number(b.text) - Number(a.text));
  return { items: uniq(items), folders: [], nextPage: pages[0]?.href ?? null };
}

const INSTITUTION_BY_HOST: [RegExp, { name: string; uf: string }][] = [
  [/(^|\.)ufop\.br$/, { name: "Universidade Federal de Ouro Preto", uf: "MG" }],
  [/(^|\.)ufjf\.br$/, { name: "Universidade Federal de Juiz de Fora", uf: "MG" }],
  [/(^|\.)ufla\.br$/, { name: "Universidade Federal de Lavras", uf: "MG" }],
  [/(^|\.)ufsj\.edu\.br$/, { name: "Universidade Federal de São João del-Rei", uf: "MG" }],
  [/(^|\.)ifmg\.edu\.br$/, { name: "Instituto Federal de Minas Gerais", uf: "MG" }],
  [/(^|\.)ifsudestemg\.edu\.br$/, { name: "Instituto Federal do Sudeste de Minas Gerais", uf: "MG" }],
  [/(^|\.)ufopa\.edu\.br$/, { name: "Universidade Federal do Oeste do Pará", uf: "PA" }],
];
const ORGANIZER_HOST_RE = /(quadrix|fadenor|idecan|access|selecao|ibfc|aocp|vunesp|fundatec|consulplan|ieses|acafe|fumarc|gestaodeconcursos|iades|concursosfcc|cesgranrio|cebraspe|eloassessoriaeservicos|conhecimento\.fgv|ibgpconcursos)\b/i;

export const UNKNOWN_INSTITUTION = "Instituição não identificada";

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
export const isOrganizerUrl = (url: string) => ORGANIZER_HOST_RE.test(hostOf(url));
export const institutionByHost = (url: string) => INSTITUTION_BY_HOST.find(([re]) => re.test(hostOf(url)))?.[1] ?? null;

const PUBLIC_BODY_RE = /\b(prefeitura|c[aâ]mara|universidade|instituto federal|conselho|tribunal|defensoria|minist[eé]rio|secretaria|assembleia|companhia|funda[cç][aã]o|autarquia|receita federal|pol[ií]cia|servi[cç]o aut[oô]nomo|cons[oó]rcio|ag[eê]ncia|empresa|munic[ií]pio|centro federal|procuradoria|banco|departamento|superintend[eê]ncia)\b/i;

/** Órgão responsável em uma página de banca: o bloco "Concurso Público / Órgão / Inscrições" ou o título da página. */
export function institutionOnOrganizerPage(pageTitle: string, text: string): string | null {
  const block = /(?:^|\n)\s*(?:concurso p[uú]blico|processo seletivo[^\n]{0,60}|sele[cç][aã]o p[uú]blica[^\n]{0,40})\s*\n\s*([^\n]{5,160}?)\s*\n\s*(?:edital|inscri)/i.exec(text.slice(0, 5000));
  // O bloco da plataforma é estruturado e traz qualquer órgão (hospital, fundação); o título da página precisa parecer um órgão
  for (const [raw, structured] of [[block?.[1], true], [pageTitle, false]] as const) {
    const name = raw?.replace(/\s+/g, " ").trim();
    if (name && (structured || PUBLIC_BODY_RE.test(name)) && !/^(concurso|processo|sele[cç])/i.test(name)) return name.replace(/\s*\/\s*[A-Z]{2}$/, "");
  }
  return null;
}

/** Área de uma seleção de professor, quando a página a informa ("Área: Química Analítica"). */
export function teachingArea(title: string, text: string): string | null {
  const m = /(?:^|[\s–—-])[áa]rea(?: de conhecimento)?\s*:\s*([^\n]{3,160})/i.exec(title) ?? /(?:^|\n)\s*[áa]reas?(?: de conhecimento)?\s*:\s*([^\n]{3,160})/i.exec(text.slice(0, 8000));
  return m ? m[1].trim() : null;
}
