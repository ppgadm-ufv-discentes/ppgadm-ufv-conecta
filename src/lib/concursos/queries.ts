/**
 * Consultas públicas do módulo Concursos e Carreiras. A listagem é filtrada em memória: o volume esperado
 * (centenas a poucos milhares de editais conferidos) permite filtros combinados e compatibilidade calculada
 * na leitura, sempre a partir do texto do edital.
 */
import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { concursos, history, sources } from "@/db/schema";
import { todayIso } from "@/lib/dates";
import { fold } from "@/lib/text";
import { FEDERAL_EDUCATION_TYPES, UF_REGION, UNCONFIRMED_STAGES } from "./catalog";
import { toOpportunities, type Opportunity } from "./opportunities";
import { adminCompatLevel, overallCompat, relevanceTags, standardProfile, type CompatLevel } from "./compat";

export type ConcursoRow = typeof concursos.$inferSelect;

export type ConcursoFilters = {
  q?: string;
  uf?: string[];
  regiao?: string;
  municipio?: string;
  esfera?: string;
  tipo?: string;
  federal_ensino?: boolean;
  carreira?: string;
  natureza?: string;
  escolaridade?: string;
  etapa?: string;
  /** abertas (padrão) | todas | previstos | encerrados | arquivados */
  situacao?: string;
  compat?: string;
  perfil?: string;
  tag?: string;
  salario?: number;
  prazo?: number;
  banca?: string;
  regime?: string;
  de?: boolean;
  confirmados?: boolean;
  ordem?: "prazo" | "remuneracao" | "publicacao" | "compatibilidade";
};

/** Visível ao público: publicados e arquivados que passaram pela aprovação. Pendentes vencidos são arquivados sem aparecer. */
const isPublic = () => or(eq(concursos.status, "publicado"), and(eq(concursos.status, "arquivado"), isNotNull(concursos.approvedAt)))!;

export function isOpen(c: Pick<ConcursoRow, "stage" | "registrationEnd" | "registrationStart">, today = todayIso()) {
  if (c.stage !== "edital_publicado") return false;
  if (c.registrationEnd && c.registrationEnd < today) return false;
  return true;
}

export function compatInput(c: ConcursoRow) {
  return { positions: c.positions ?? [], requirementsText: c.requirementsText, minEducation: c.minEducation, evidence: c.evidence, title: c.title };
}

export type ConcursoListItem = ConcursoRow & { admLevel: CompatLevel | null; profileLevel: CompatLevel | null; derivedTags: string[]; open: boolean };

const LEVEL_RANK: Record<string, number> = { compativel: 2, possivel: 1, incompativel: 0 };

export async function searchConcursos(f: ConcursoFilters): Promise<ConcursoListItem[]> {
  const situacao = f.situacao ?? "abertas";
  const rows = await db
    .select()
    .from(concursos)
    .where(situacao === "arquivados" ? and(eq(concursos.status, "arquivado"), isNotNull(concursos.approvedAt)) : eq(concursos.status, "publicado"));
  const today = todayIso();
  const q = f.q ? fold(f.q) : null;
  const out: ConcursoListItem[] = [];
  for (const c of rows) {
    const open = isOpen(c, today);
    if (situacao === "abertas" && !open) continue;
    if (situacao === "previstos" && !UNCONFIRMED_STAGES.has(c.stage)) continue;
    if (situacao === "encerrados" && !["encerrado", "cancelado", "suspenso"].includes(c.stage) && open) continue;
    if (f.confirmados && (!c.confirmedOfficial || UNCONFIRMED_STAGES.has(c.stage))) continue;
    if (f.uf?.length && !(c.uf && f.uf.includes(c.uf)) && !(f.uf.includes("BR") && c.sphere === "federal" && !c.uf)) continue;
    if (f.regiao && !(c.uf && UF_REGION[c.uf] === f.regiao)) continue;
    if (f.municipio && !fold(c.municipality ?? "").includes(fold(f.municipio))) continue;
    if (f.esfera && c.sphere !== f.esfera) continue;
    if (f.tipo && c.institutionType !== f.tipo) continue;
    if (f.federal_ensino && !FEDERAL_EDUCATION_TYPES.has(c.institutionType)) continue;
    if (f.carreira && !c.careers.includes(f.carreira)) continue;
    if (f.natureza && c.nature !== f.natureza) continue;
    if (f.escolaridade && c.minEducation !== f.escolaridade && !(c.positions ?? []).some((p) => p.education === f.escolaridade)) continue;
    if (f.etapa && c.stage !== f.etapa) continue;
    if (f.salario && !((c.salaryMax ?? c.salaryMin ?? 0) >= f.salario)) continue;
    if (f.prazo && !(c.registrationEnd && c.registrationEnd >= today && c.registrationEnd <= addDays(today, f.prazo))) continue;
    if (f.banca && fold(c.organizer ?? "") !== fold(f.banca)) continue;
    if (f.regime && c.regime !== f.regime) continue;
    if (f.de && !c.exclusiveDedication) continue;
    if (q) {
      const hay = fold([c.title, c.institution, c.institutionAcronym, c.municipality, c.organizer, c.summary, ...(c.positions ?? []).map((p) => `${p.title} ${p.area ?? ""}`)].filter(Boolean).join(" "));
      if (!q.split(/\s+/).every((w) => hay.includes(w))) continue;
    }
    const input = compatInput(c);
    const derivedTags = [...new Set([...relevanceTags(input), ...(c.tags ?? [])])];
    if (f.tag && !derivedTags.includes(f.tag)) continue;
    const admLevel = adminCompatLevel(input);
    if (f.compat === "adm" && !(admLevel && admLevel !== "incompativel")) continue;
    if (f.compat && f.compat !== "adm" && admLevel !== f.compat) continue;
    const profileLevel = f.perfil ? overallCompat(input, standardProfile(f.perfil)).level : null;
    if (f.perfil && profileLevel === "incompativel") continue;
    out.push({ ...c, admLevel, profileLevel, derivedTags, open });
  }
  const ordem = f.ordem ?? "prazo";
  const byDeadline = (a: ConcursoListItem, b: ConcursoListItem) => (a.registrationEnd ?? "9999") .localeCompare(b.registrationEnd ?? "9999");
  out.sort((a, b) => {
    if (ordem === "remuneracao") return (b.salaryMax ?? b.salaryMin ?? 0) - (a.salaryMax ?? a.salaryMin ?? 0) || byDeadline(a, b);
    if (ordem === "publicacao") return +b.firstSeenAt - +a.firstSeenAt;
    if (ordem === "compatibilidade") {
      const la = LEVEL_RANK[(a.profileLevel ?? a.admLevel) as string] ?? -1;
      const lb = LEVEL_RANK[(b.profileLevel ?? b.admLevel) as string] ?? -1;
      return lb - la || byDeadline(a, b);
    }
    return byDeadline(a, b);
  });
  return out;
}

function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function getConcursoBySlug(slug: string) {
  const [c] = await db
    .select()
    .from(concursos)
    .where(and(eq(concursos.slug, slug), isPublic()));
  return c ?? null;
}

export async function getConcursosByIds(ids: number[]) {
  if (!ids.length) return [];
  return db
    .select()
    .from(concursos)
    .where(and(inArray(concursos.id, ids.slice(0, 50)), isPublic()));
}

/** Histórico público: só mudanças de conteúdo do edital (sem notas internas da equipe). */
export async function concursoHistory(id: number) {
  const rows = await db
    .select()
    .from(history)
    .where(and(eq(history.entity, "concurso"), eq(history.entityId, id)))
    .orderBy(desc(history.createdAt))
    .limit(40);
  return rows.filter((h) => h.changeType !== "alteracao_detectada");
}

/** Todos os cargos dos editais publicados e arquivados, um item por cargo. */
export async function loadOpportunities(now = new Date()): Promise<Opportunity[]> {
  const rows = await db.select().from(concursos).where(isPublic());
  return rows.flatMap((c) => toOpportunities(c, now));
}

/** Situação da coleta automática de concursos, exibida na página pública. */
export async function concursoSourcesStatus() {
  const rows = await db.select({ active: sources.active, at: sources.lastSuccessAt }).from(sources).where(eq(sources.target, "concursos"));
  const times = rows.map((r) => (r.at ? +r.at : 0));
  const last = Math.max(0, ...times);
  return { active: rows.filter((r) => r.active).length, lastSuccessAt: last ? new Date(last) : null };
}

export async function concursoFacets() {
  const rows = await db
    .select({ uf: concursos.uf, organizer: concursos.organizer, n: sql<number>`count(*)::int` })
    .from(concursos)
    .where(eq(concursos.status, "publicado"))
    .groupBy(concursos.uf, concursos.organizer);
  const byUf: Record<string, number> = {};
  const organizers = new Set<string>();
  for (const r of rows) {
    if (r.uf) byUf[r.uf] = (byUf[r.uf] ?? 0) + r.n;
    if (r.organizer) organizers.add(r.organizer);
  }
  return { byUf, organizers: [...organizers].sort() };
}

/** Contador de uso anônimo (indicadores do painel; sem dados pessoais). */
export async function bumpUsage(key: string) {
  try {
    const { usageCounters } = await import("@/db/schema");
    await db
      .insert(usageCounters)
      .values({ day: todayIso(), key, n: 1 })
      .onConflictDoUpdate({ target: [usageCounters.day, usageCounters.key], set: { n: sql`${usageCounters.n} + 1` } });
  } catch {
    /* contador é opcional */
  }
}
