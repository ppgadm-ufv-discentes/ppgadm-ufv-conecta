import crypto from "node:crypto";

/** Remove acentos e converte para minúsculas — usado em buscas e comparações. */
export function fold(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function normalizeTitle(input: string): string {
  return fold(input)
    .replace(/&/g, " e ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(input: string, max = 80): string {
  const s = normalizeTitle(input).replace(/\s/g, "-").slice(0, max).replace(/-+$/g, "");
  return s || "item";
}

export function uniqueSlug(base: string): string {
  return `${slugify(base, 70)}-${crypto.randomBytes(3).toString("hex")}`;
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function sha1(input: string): string {
  return crypto.createHash("sha1").update(input).digest("hex");
}

export function collapseWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

export function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  const cut = input.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
}

/** Normaliza ISSN para o formato 0000-0000 (ou null se inválido). */
export function normalizeIssn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.toUpperCase().replace(/[^0-9X]/g, "");
  if (digits.length !== 8) return null;
  return `${digits.slice(0, 4)}-${digits.slice(4)}`;
}

/** Valida o dígito verificador do ISSN (ISO 3297). */
export function isValidIssn(issn: string | null | undefined): boolean {
  const n = normalizeIssn(issn);
  if (!n) return false;
  const d = n.replace("-", "");
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += Number(d[i]) * (8 - i);
  const check = (11 - (sum % 11)) % 11;
  const expected = check === 10 ? "X" : String(check);
  return d[7] === expected;
}

/** Extrai todos os ISSNs de um texto (ex.: "1234-5678; 8765-4321"). */
export function extractIssns(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const found = new Set<string>();
  for (const m of raw.toUpperCase().matchAll(/\b(\d{4})-?(\d{3}[\dX])\b/g)) {
    found.add(`${m[1]}-${m[2]}`);
  }
  return [...found];
}

/** Similaridade de Jaccard entre conjuntos de palavras (0–1). */
export function titleSimilarity(a: string, b: string): number {
  const stop = new Set(["de", "da", "do", "das", "dos", "e", "the", "of", "and", "a", "o", "em", "in", "for", "para", "on", "na", "no"]);
  const ta = new Set(normalizeTitle(a).split(" ").filter((w) => w.length > 1 && !stop.has(w)));
  const tb = new Set(normalizeTitle(b).split(" ").filter((w) => w.length > 1 && !stop.has(w)));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const w of ta) if (tb.has(w)) inter++;
  return inter / (ta.size + tb.size - inter);
}

/** Normaliza URL para deduplicação (sem fragmento, sem parâmetros de rastreamento, sem barra final). */
export function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    u.hash = "";
    for (const p of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_|_hs)/i.test(p)) u.searchParams.delete(p);
    }
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    let s = u.toString();
    if (s.endsWith("/")) s = s.slice(0, -1);
    return s.replace(/^http:/, "https:");
  } catch {
    return raw.trim();
  }
}

/** Domínio registrável aproximado (ex.: periodicos.fgv.br -> fgv.br; journals.sagepub.com -> sagepub.com). */
export function registrableDomain(rawUrl: string): string | null {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    const parts = host.split(".");
    const twoLevelTlds = new Set(["com.br", "org.br", "gov.br", "edu.br", "ac.uk", "co.uk", "org.uk", "com.au", "edu.au", "org.ar", "com.mx", "edu.co", "gob.mx"]);
    const lastTwo = parts.slice(-2).join(".");
    if (twoLevelTlds.has(lastTwo) && parts.length >= 3) return parts.slice(-3).join(".");
    return lastTwo;
  } catch {
    return null;
  }
}

export function isHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Escapa texto para inserção em HTML (e-mails gerados no servidor). */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Converte "rótulo | url" (uma por linha) em lista de links. */
export function parseLinkLines(input: string | null | undefined): { label: string; url: string }[] {
  if (!input) return [];
  return input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [a, b] = line.split("|").map((s) => s.trim());
      if (b) return { label: a, url: b };
      return { label: a, url: a };
    })
    .filter((l) => isHttpUrl(l.url));
}

export function linkLinesToText(links: { label: string; url: string }[] | null | undefined): string {
  return (links ?? []).map((l) => (l.label && l.label !== l.url ? `${l.label} | ${l.url}` : l.url)).join("\n");
}

export function parseTags(input: string | null | undefined): string[] {
  if (!input) return [];
  return [...new Set(input.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean))];
}
