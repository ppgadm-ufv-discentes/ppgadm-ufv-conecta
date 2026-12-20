/**
 * Identidade de um concurso para deduplicação: mesma instituição + mesmo número/ano de edital.
 * Dentro do edital, cada cargo é identificado por código (ou nome e área) e localidade.
 */
import type { ConcursoPosition } from "@/db/schema";
import { fold, normalizeTitle, titleSimilarity } from "@/lib/text";

/** "Prefeitura Municipal de Santa Luzia - MG" e "Prefeitura de Santa Luzia" têm a mesma chave. */
export function institutionKey(name: string): string {
  return fold(name)
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s*[-–—/]\s*[a-z]{2}\s*$/, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\b(municipal|municipio|de|da|do|das|dos|e|a|o|educacao|ciencia|tecnologia)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function editalNumberKey(n: string | null | undefined): string | null {
  const m = /\d+/.exec(n ?? "");
  return m ? String(Number(m[0])) : null;
}

export type EditalIdent = { institution: string; institutionAcronym?: string | null; editalNumber?: string | null; editalYear?: number | null; uf?: string | null };

export function sameInstitution(a: EditalIdent, b: EditalIdent): boolean {
  const ka = institutionKey(a.institution);
  const kb = institutionKey(b.institution);
  // Municípios homônimos em estados diferentes não são a mesma instituição
  if (ka && ka === kb) return !(a.uf && b.uf && a.uf !== b.uf);
  const acronym = (x: EditalIdent) => fold(x.institutionAcronym ?? "").replace(/[^a-z0-9]/g, "");
  const aa = acronym(a),
    ab = acronym(b);
  if (aa && ab) return aa === ab && !(a.uf && b.uf && a.uf !== b.uf);
  // Registros automáticos costumam trazer só a sigla no nome ("COFEN — ...")
  if (aa.length >= 3 && kb.split(" ").includes(aa)) return true;
  if (ab.length >= 3 && ka.split(" ").includes(ab)) return true;
  return titleSimilarity(normalizeTitle(a.institution), normalizeTitle(b.institution)) >= 0.9;
}

export function sameEdital(a: EditalIdent, b: EditalIdent): boolean {
  const na = editalNumberKey(a.editalNumber);
  if (!na || na !== editalNumberKey(b.editalNumber)) return false;
  if (a.editalYear && b.editalYear && a.editalYear !== b.editalYear) return false;
  return sameInstitution(a, b);
}

const titleKey = (s: string | null | undefined) => normalizeTitle((s ?? "").replace(/\([^)]*\)/g, " "));

/** Mesmo cargo do mesmo edital. A localidade só distingue quando os dois lados a informam. */
export function samePosition(a: ConcursoPosition, b: ConcursoPosition): boolean {
  if (a.location && b.location && fold(a.location) !== fold(b.location)) return false;
  if (a.code && b.code) return a.code.replace(/^0+/, "") === b.code.replace(/^0+/, "");
  if (titleKey(a.title) !== titleKey(b.title)) return false;
  return !a.area || !b.area || titleKey(a.area) === titleKey(b.area);
}

/** Vagas imediatas de um edital: soma dos cargos detalhados ou, na falta deles, o total informado. */
export function immediateVacancies(c: { positions?: ConcursoPosition[] | null; vacancies: number | null }): number | null {
  const ps = c.positions ?? [];
  if (ps.some((p) => p.vacancies != null)) return ps.reduce((s, p) => s + (p.vacancies ?? 0), 0);
  return c.vacancies;
}
