import type { ConcursoFilters } from "./queries";
import { isIsoDate } from "@/lib/dates";
import { STANDARD_PROFILES, UF_NAME } from "./catalog";
import { QUICK, TABS, type OpportunityFilters } from "./opportunities";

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

const TAB_KEYS = new Set([...TABS.map(([k]) => k), "previstos"]);
const QUICK_KEYS = new Set(QUICK.map(([k]) => k));
/** Endereços da versão anterior da página continuam funcionando. */
const OLD_SITUATION: Record<string, string> = { previstos: "previstos", encerrados: "encerrados", arquivados: "encerrados" };

/** Filtros da listagem por cargo (/concursos e exportações). */
export function parseOpportunityFilters(sp: SP): OpportunityFilters {
  const b = parseConcursoFilters(sp);
  const one = (k: string, max = 120) => {
    const v = Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined);
    return v?.trim().slice(0, max) || undefined;
  };
  const num = (k: string) => {
    const n = Number(one(k));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const date = (k: string) => {
    const v = one(k);
    return v && isIsoDate(v) ? v : undefined;
  };
  const rapido = new Set((one("rapido") ?? "").split(",").filter((k) => QUICK_KEYS.has(k)));
  if (b.compat === "adm" || b.compat === "compativel") rapido.add("adm");
  if (b.prazo && b.prazo <= 7) rapido.add("ultimos");
  const aba = one("aba") ?? OLD_SITUATION[one("situacao") ?? ""];
  const ordem = one("ordem");
  const vagas = one("vagas");
  return {
    aba: aba && TAB_KEYS.has(aba) ? aba : "todos",
    q: b.q,
    instituicao: one("instituicao"),
    cargo: one("cargo"),
    uf: (b.uf ?? []).filter((u) => UF_NAME[u]),
    municipio: b.municipio,
    regiao: b.regiao,
    escolaridade: b.escolaridade,
    titulacao: one("titulacao"),
    area: one("area") ?? b.tag,
    salario: b.salario,
    salario_ate: num("salario_ate"),
    jornada: num("jornada"),
    esfera: b.esfera,
    tipo: b.tipo,
    federal_ensino: !!b.federal_ensino,
    regime: b.regime,
    natureza: b.natureza,
    carreira: b.carreira,
    banca: b.banca,
    inscricoes_de: date("inscricoes_de"),
    inscricoes_ate: date("inscricoes_ate"),
    vagas: vagas === "imediatas" || vagas === "reserva" ? vagas : undefined,
    perfil: b.perfil,
    de: !!b.de,
    confirmados: !!b.confirmados,
    rapido: [...rapido],
    ordem: ordem === "remuneracao" || ordem === "publicacao" || ordem === "vagas" ? ordem : "prazo",
  };
}

/** Quantos filtros do bloco "Mais filtros" estão em uso. */
export function activeAdvanced(f: OpportunityFilters): number {
  const keys = ["instituicao", "cargo", "municipio", "regiao", "titulacao", "area", "perfil", "salario", "salario_ate", "jornada", "esfera", "tipo", "regime", "natureza", "carreira", "banca", "vagas", "inscricoes_de", "inscricoes_ate", "federal_ensino", "de", "confirmados"] as const;
  return keys.filter((k) => !!f[k]).length;
}
