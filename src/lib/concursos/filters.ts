import type { ConcursoFilters } from "./queries";
import { STANDARD_PROFILES, UF_NAME } from "./catalog";

type SP = Record<string, string | string[] | undefined>;

export function parseConcursoFilters(sp: SP): ConcursoFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : Array.isArray(sp[k]) ? (sp[k] as string[])[0] : undefined) || undefined;
  const many = (k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[]) : typeof sp[k] === "string" ? (sp[k] as string).split(",") : []).filter(Boolean);
  const num = (k: string) => {
    const n = Number(one(k));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const ordem = one("ordem");
  const perfil = one("perfil");
  return {
    q: one("q")?.slice(0, 120),
    uf: many("uf").filter((u) => UF_NAME[u] || u === "BR"),
    regiao: one("regiao"),
    municipio: one("municipio")?.slice(0, 80),
    esfera: one("esfera"),
    tipo: one("tipo"),
    federal_ensino: one("federal_ensino") === "1",
    carreira: one("carreira"),
    natureza: one("natureza"),
    escolaridade: one("escolaridade"),
    etapa: one("etapa"),
    situacao: one("situacao") ?? "abertas",
    compat: one("compat"),
    perfil: perfil && STANDARD_PROFILES[perfil] ? perfil : undefined,
    tag: one("tag"),
    salario: num("salario"),
    prazo: num("prazo"),
    banca: one("banca"),
    regime: one("regime"),
    de: one("de") === "1",
    confirmados: one("confirmados") === "1",
    ordem: ordem === "remuneracao" || ordem === "publicacao" || ordem === "compatibilidade" ? ordem : "prazo",
  };
}

export function filtersQuery(sp: SP, extra: Record<string, string | null> = {}, drop: string[] = ["pagina"]) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (drop.includes(k) || k in extra) continue;
    for (const x of Array.isArray(v) ? v : v ? [v] : []) p.append(k, x);
  }
  for (const [k, v] of Object.entries(extra)) if (v != null) p.set(k, v);
  return p.toString();
}
