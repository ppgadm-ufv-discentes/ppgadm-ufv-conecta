/**
 * Consultas usadas pelas páginas públicas. Somente registros publicados/confirmados aparecem,
 * exceto quando a página indica explicitamente "em verificação".
 */
import { and, asc, desc, eq, gte, inArray, isNotNull, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  calls,
  commissions,
  congresses,
  defenses,
  documents,
  evaluationCriteria,
  events,
  indicatorImports,
  journalClassifications,
  journalIndicators,
  journals,
  labs,
  monitorRuns,
  news,
  opportunities,
  representatives,
  researchGroups,
  researchLines,
  rulesets,
  sources,
} from "@/db/schema";
import { INTERNATIONAL_KINDS } from "@/lib/catalog";
import { getActiveRuleset } from "@/lib/classification/service";
import { addDaysIso, daysUntil, startOfDayUtc, todayIso } from "@/lib/dates";
import { fold } from "@/lib/text";

export type Journal = typeof journals.$inferSelect;
export type Call = typeof calls.$inferSelect;
export type Classification = typeof journalClassifications.$inferSelect;

export const LEVEL_RANK: Record<string, number> = { MB: 0, B: 1, R: 2, F: 3, NC: 4 };

/* ------------------------------ Periódicos ------------------------------ */

/** Bases em que o periódico aparece (listas importadas ativas + indexação verificada). */
export async function getJournalBases(journalIds: number[]) {
  const out = new Map<number, Set<string>>();
  if (!journalIds.length) return out;
  const rows = await db
    .select({ journalId: journalIndicators.journalId, base: journalIndicators.base })
    .from(journalIndicators)
    .innerJoin(indicatorImports, eq(indicatorImports.id, journalIndicators.importId))
    .where(and(inArray(journalIndicators.journalId, journalIds), eq(indicatorImports.status, "ativo")));
  for (const r of rows) {
    if (!r.journalId) continue;
    if (!out.has(r.journalId)) out.set(r.journalId, new Set());
    out.get(r.journalId)!.add(r.base);
  }
  const js = await db.select({ id: journals.id, indexing: journals.indexing }).from(journals).where(inArray(journals.id, journalIds));
  for (const j of js) {
    if (!out.has(j.id)) out.set(j.id, new Set());
    for (const i of j.indexing ?? []) out.get(j.id)!.add(i.base.toUpperCase());
  }
  return out;
}

/** Rótulos amigáveis para as bases de indexação/indicadores. */
export const INDEX_LABEL: Record<string, string> = {
  SCIELO: "SciELO Brasil",
  SPELL: "SPELL",
  DOAJ: "DOAJ",
  SJR: "Scopus (SJR)",
  JCR: "Web of Science (JCR)",
  ABDC: "ABDC",
  AJG: "ABS/AJG",
  QUALIS: "Qualis (ciclo anterior)",
};

export async function getClassificationMap(journalIds: number[]) {
  const ruleset = await getActiveRuleset();
  if (!ruleset || !journalIds.length) return { ruleset, map: new Map<number, Classification>() };
  const rows = await db
    .select()
    .from(journalClassifications)
    .where(and(eq(journalClassifications.rulesetId, ruleset.id), inArray(journalClassifications.journalId, journalIds)));
  return { ruleset, map: new Map(rows.map((r) => [r.journalId, r])) };
}

/* ------------------------------ Chamadas ------------------------------ */

export type CallFilters = {
  q?: string;
  area?: string;
  linha?: string;
  nivel?: string[]; // MB, B, R, F, NC
  escopo?: string; // nacional | internacional
  idioma?: string;
  prazo?: string; // 7 | 15 | 30 | 90 | (vazio)
  indexacao?: string; // SCIELO, SPELL, DOAJ, SJR, JCR
  taxa?: string; // sem_taxa | com_taxa | nao_informado
  tipo?: string;
  ano?: string;
  periodico?: string;
  status?: "confirmadas" | "todas" | "encerradas";
  ordem?: "prazo" | "cadastro" | "classificacao" | "relevancia";
  fluxo?: "excluir" | "somente" | "incluir";
};

export type CallRow = {
  call: Call;
  journal: Journal | null;
  classification: Classification | null;
  bases: string[];
  daysLeft: number | null;
};

export async function searchCalls(f: CallFilters): Promise<CallRow[]> {
  const statuses = f.status === "todas" ? ["confirmada", "pendente_revisao"] : f.status === "encerradas" ? ["encerrada", "arquivada"] : ["confirmada"];
  const rows = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(inArray(calls.status, statuses));
  const ids = [...new Set(rows.map((r) => r.j?.id).filter(Boolean) as number[])];
  const { map: cls } = await getClassificationMap(ids);
  const basesMap = await getJournalBases(ids);
  const today = todayIso();

  let out: CallRow[] = rows.map(({ c, j }) => ({
    call: c,
    journal: j,
    classification: j ? cls.get(j.id) ?? null : null,
    bases: j ? [...(basesMap.get(j.id) ?? [])] : [],
    daysLeft: c.deadline ? daysUntil(c.deadline) : null,
  }));

  if (f.fluxo === "somente") out = out.filter((r) => r.call.callType === "fluxo_continuo");
  else if (f.fluxo !== "incluir") out = out.filter((r) => r.call.callType !== "fluxo_continuo");
  if (f.q?.trim()) {
    const q = fold(f.q.trim());
    out = out.filter((r) => fold([r.call.titleOriginal, r.call.summaryPt, r.call.themes.join(" "), r.journal?.title, r.journal?.acronym].filter(Boolean).join(" ")).includes(q));
  }
  if (f.area) out = out.filter((r) => r.call.areas.includes(f.area!));
  if (f.linha) out = out.filter((r) => r.call.lineAdherence.some((l) => l.line === f.linha && l.score >= 30));
  if (f.nivel?.length) out = out.filter((r) => f.nivel!.includes(r.classification?.level ?? "NC"));
  if (f.escopo) out = out.filter((r) => r.call.scope === f.escopo);
  if (f.idioma) out = out.filter((r) => r.call.languages.includes(f.idioma!) || (!r.call.languages.length && (r.journal?.languages ?? []).includes(f.idioma!)) || (!r.call.languages.length && r.call.pageLanguage === f.idioma));
  if (f.prazo) {
    const lim = addDaysIso(today, Number(f.prazo));
    out = out.filter((r) => r.call.deadline && r.call.deadline >= today && r.call.deadline <= lim);
  }
  if (f.indexacao) out = out.filter((r) => r.bases.includes(f.indexacao!));
  if (f.taxa) out = out.filter((r) => r.call.apcStatus === f.taxa);
  if (f.tipo) out = out.filter((r) => r.call.callType === f.tipo);
  if (f.ano) out = out.filter((r) => String(r.call.publicationYear ?? "") === f.ano);
  if (f.periodico) out = out.filter((r) => String(r.journal?.id ?? "") === f.periodico);

  const ord = f.ordem ?? "prazo";
  const lvl = (r: CallRow) => LEVEL_RANK[r.classification?.level ?? "NC"];
  const dl = (r: CallRow) => r.call.deadline ?? "9999-12-31";
  out.sort((a, b) => {
    if (ord === "cadastro") return b.call.firstSeenAt.getTime() - a.call.firstSeenAt.getTime();
    if (ord === "classificacao") return lvl(a) - lvl(b) || dl(a).localeCompare(dl(b));
    if (ord === "relevancia") return b.call.adherenceScore - a.call.adherenceScore || lvl(a) - lvl(b);
    return dl(a).localeCompare(dl(b)) || lvl(a) - lvl(b);
  });
  return out;
}

export async function getCallBySlug(slug: string) {
  const [row] = await db.select({ c: calls, j: journals }).from(calls).leftJoin(journals, eq(journals.id, calls.journalId)).where(eq(calls.slug, slug));
  if (!row || row.c.status === "descartada") return null;
  const { ruleset, map } = await getClassificationMap(row.j ? [row.j.id] : []);
  const bases = row.j ? [...((await getJournalBases([row.j.id])).get(row.j.id) ?? [])] : [];
  return { call: row.c, journal: row.j, classification: row.j ? map.get(row.j.id) ?? null : null, ruleset, bases };
}

export async function callFacetValues() {
  const rows = await db
    .select({ languages: calls.languages, pageLanguage: calls.pageLanguage, year: calls.publicationYear, type: calls.callType })
    .from(calls)
    .where(inArray(calls.status, ["confirmada", "pendente_revisao"]));
  const languages = new Set<string>();
  const years = new Set<number>();
  for (const r of rows) {
    for (const l of r.languages) languages.add(l);
    if (r.pageLanguage) languages.add(r.pageLanguage);
    if (r.year) years.add(r.year);
  }
  return { languages: [...languages].sort(), years: [...years].sort() };
}

/* ------------------------------ Periódicos (lista) ------------------------------ */

export async function listJournals(f: { q?: string; nivel?: string[]; base?: string; escopo?: string }) {
  const js = await db
    .select({ id: journals.id, title: journals.title, acronym: journals.acronym, issn: journals.issn, eissn: journals.eissn, publisher: journals.publisher, country: journals.country })
    .from(journals)
    .orderBy(asc(journals.titleNormalized));
  const ids = js.map((j) => j.id);
  const { ruleset, map } = await getClassificationMap(ids);
  const basesMap = await getJournalBases(ids);
  const openCounts = await db
    .select({ journalId: calls.journalId, n: sql<number>`count(*)::int` })
    .from(calls)
    .where(eq(calls.status, "confirmada"))
    .groupBy(calls.journalId);
  const counts = new Map(openCounts.map((r) => [r.journalId, r.n]));
  let rows = js.map((j) => ({ journal: j, classification: map.get(j.id) ?? null, bases: [...(basesMap.get(j.id) ?? [])], openCalls: counts.get(j.id) ?? 0 }));
  if (f.q?.trim()) {
    const q = fold(f.q.trim());
    rows = rows.filter((r) => fold(`${r.journal.title} ${r.journal.acronym ?? ""} ${r.journal.issn ?? ""} ${r.journal.eissn ?? ""} ${r.journal.publisher ?? ""}`).includes(q));
  }
  if (f.nivel?.length) rows = rows.filter((r) => f.nivel!.includes(r.classification?.level ?? "NC"));
  if (f.base) rows = rows.filter((r) => r.bases.includes(f.base!));
  if (f.escopo === "nacional") rows = rows.filter((r) => r.journal.country === "Brasil");
  if (f.escopo === "internacional") rows = rows.filter((r) => r.journal.country && r.journal.country !== "Brasil");
  rows.sort((a, b) => LEVEL_RANK[a.classification?.level ?? "NC"] - LEVEL_RANK[b.classification?.level ?? "NC"] || a.journal.title.localeCompare(b.journal.title, "pt-BR"));
  return { ruleset, rows };
}

export async function getJournalDetail(id: number) {
  const [j] = await db.select().from(journals).where(eq(journals.id, id));
  if (!j) return null;
  const { ruleset, map } = await getClassificationMap([id]);
  const indicators = await db
    .select({ i: journalIndicators, imp: indicatorImports })
    .from(journalIndicators)
    .leftJoin(indicatorImports, eq(indicatorImports.id, journalIndicators.importId))
    .where(eq(journalIndicators.journalId, id))
    .orderBy(asc(journalIndicators.base), desc(journalIndicators.referenceYear));
  const journalCalls = await db.select().from(calls).where(and(eq(calls.journalId, id), inArray(calls.status, ["confirmada", "pendente_revisao", "encerrada"]))).orderBy(desc(calls.firstSeenAt));
  return { journal: j, classification: map.get(id) ?? null, ruleset, indicators, calls: journalCalls };
}

export async function getRulesetHistory() {
  return db.select().from(rulesets).orderBy(desc(rulesets.id));
}

export async function listIndicatorImports() {
  return db.select().from(indicatorImports).orderBy(desc(indicatorImports.importedAt));
}

export async function listEvaluationCriteria() {
  return db.select().from(evaluationCriteria).where(eq(evaluationCriteria.active, true)).orderBy(asc(evaluationCriteria.label));
}

/* ------------------------------ Agenda ------------------------------ */

export async function upcomingEvents(opts: { limit?: number; categories?: string[]; training?: boolean; commissionId?: number; labId?: number; includePast?: boolean } = {}) {
  const now = startOfDayUtc(todayIso());
  const where = [eq(events.status, "publicado")];
  if (!opts.includePast) where.push(or(gte(events.startsAt, now), gte(events.endsAt, now))!);
  if (opts.categories?.length) where.push(inArray(events.categorySlug, opts.categories));
  if (opts.training) where.push(isNotNull(events.trainingType));
  if (opts.commissionId) where.push(eq(events.commissionId, opts.commissionId));
  if (opts.labId) where.push(eq(events.labId, opts.labId));
  return db
    .select()
    .from(events)
    .where(and(...where))
    .orderBy(opts.includePast ? desc(events.startsAt) : asc(events.startsAt))
    .limit(opts.limit ?? 50);
}

export async function upcomingDefenses(limit = 50) {
  return db
    .select()
    .from(defenses)
    .where(and(eq(defenses.status, "aprovada"), gte(defenses.startsAt, startOfDayUtc(todayIso()))))
    .orderBy(asc(defenses.startsAt))
    .limit(limit);
}

export async function pastDefenses(limit = 30) {
  return db
    .select()
    .from(defenses)
    .where(and(inArray(defenses.status, ["aprovada", "realizada"]), lte(defenses.startsAt, startOfDayUtc(todayIso()))))
    .orderBy(desc(defenses.startsAt))
    .limit(limit);
}

export type DeadlineItem = {
  key: string;
  date: string;
  days: number;
  title: string;
  context: string;
  kind: "chamada" | "congresso" | "edital";
  url: string;
  level?: string | null;
  isDemo: boolean;
};

/** Prazos confirmados nos próximos `days` dias (chamadas, congressos, editais). */
export async function upcomingDeadlines(days = 30): Promise<DeadlineItem[]> {
  const today = todayIso();
  const lim = addDaysIso(today, days);
  const out: DeadlineItem[] = [];
  const cl = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(and(eq(calls.status, "confirmada"), isNotNull(calls.deadline), gte(calls.deadline, today), lte(calls.deadline, lim)));
  const { map } = await getClassificationMap(cl.map((r) => r.j?.id).filter(Boolean) as number[]);
  for (const { c, j } of cl) {
    out.push({
      key: `c${c.id}`,
      date: c.deadline!,
      days: daysUntil(c.deadline!),
      title: c.titleOriginal,
      context: j ? j.acronym || j.title : "Periódico não identificado",
      kind: "chamada",
      url: `/oportunidades/chamadas/${c.slug}`,
      level: j ? map.get(j.id)?.level ?? "NC" : "NC",
      isDemo: c.isDemo,
    });
  }
  const cg = await db.select().from(congresses).where(eq(congresses.status, "confirmado"));
  for (const c of cg) {
    const name = [c.acronym || c.name, c.edition].filter(Boolean).join(" ");
    for (const [field, label] of [
      ["submissionDeadline", "Submissão de trabalhos"],
      ["registrationDeadline", "Inscrições"],
    ] as const) {
      const d = c[field];
      if (d && d >= today && d <= lim) out.push({ key: `g${c.id}${field}`, date: d, days: daysUntil(d), title: `${label} — ${name}`, context: c.organizer ?? "", kind: "congresso", url: `/congressos/${c.slug}`, isDemo: c.isDemo });
    }
  }
  const op = await db
    .select()
    .from(opportunities)
    .where(and(eq(opportunities.status, "publicado"), isNotNull(opportunities.deadline), gte(opportunities.deadline, today), lte(opportunities.deadline, lim)));
  for (const o of op) {
    const intl = o.international || INTERNATIONAL_KINDS.has(o.kind);
    out.push({ key: `o${o.id}`, date: o.deadline!, days: daysUntil(o.deadline!), title: o.title, context: o.funder ?? "", kind: "edital", url: intl ? `/internacionalizacao#oportunidade-${o.id}` : `/editais#edital-${o.id}`, isDemo: o.isDemo });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export async function listCongresses() {
  const rows = await db.select().from(congresses);
  const today = todayIso();
  const next = (c: (typeof rows)[number]) =>
    c.status === "confirmado" ? [c.submissionDeadline, c.registrationDeadline, c.startDate].filter((d): d is string => !!d && d >= today).sort()[0] ?? "9999" : "9999";
  return rows.sort((a, b) => next(a).localeCompare(next(b)) || (a.acronym ?? a.name).localeCompare(b.acronym ?? b.name, "pt-BR"));
}

export async function getCongress(slug: string) {
  const [c] = await db.select().from(congresses).where(eq(congresses.slug, slug));
  return c ?? null;
}

export async function listOpportunities(opts: { international?: boolean; includeClosed?: boolean } = {}) {
  const rows = await db
    .select()
    .from(opportunities)
    .where(inArray(opportunities.status, opts.includeClosed ? ["publicado", "encerrado"] : ["publicado"]))
    .orderBy(sql`${opportunities.deadline} asc nulls last`);
  if (opts.international === undefined) return rows;
  return rows.filter((o) => (o.international || INTERNATIONAL_KINDS.has(o.kind)) === opts.international);
}

export async function latestNews(limit = 5) {
  return db.select().from(news).where(eq(news.status, "publicado")).orderBy(desc(news.publishedAt)).limit(limit);
}

export async function lastMonitorRun(): Promise<typeof monitorRuns.$inferSelect | null> {
  const [run] = await db.select().from(monitorRuns).where(ne(monitorRuns.status, "executando")).orderBy(desc(monitorRuns.id)).limit(1);
  return run ?? null;
}

/** Fontes monitoradas (lista pública: nome, endereço, situação e última verificação). */
export async function listPublicSources() {
  return db
    .select({
      id: sources.id,
      name: sources.name,
      kind: sources.kind,
      url: sources.url,
      target: sources.target,
      official: sources.official,
      active: sources.active,
      lastCheckedAt: sources.lastCheckedAt,
      lastSuccessAt: sources.lastSuccessAt,
      lastStatus: sources.lastStatus,
      notes: sources.notes,
    })
    .from(sources)
    .where(sql`${sources.url} not like 'manual:%' and ${sources.target} <> 'concursos'`)
    .orderBy(asc(sources.target), asc(sources.name));
}

export async function recentMonitorRuns(limit = 10) {
  return db.select().from(monitorRuns).orderBy(desc(monitorRuns.id)).limit(limit);
}

export async function activeSourceCount() {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(sources).where(eq(sources.active, true));
  return r?.n ?? 0;
}

export async function getLines() {
  return db.select().from(researchLines).where(eq(researchLines.active, true)).orderBy(asc(researchLines.sort));
}

export async function listCommissions() {
  return db.select().from(commissions).where(eq(commissions.active, true)).orderBy(asc(commissions.sort), asc(commissions.name));
}

export async function getCommission(slug: string) {
  const [c] = await db.select().from(commissions).where(and(eq(commissions.slug, slug), eq(commissions.active, true)));
  return c ?? null;
}

export async function listRepresentatives() {
  return db.select().from(representatives).where(eq(representatives.active, true)).orderBy(asc(representatives.body), sql`case ${representatives.seat} when 'titular' then 0 when 'suplente' then 1 else 2 end`, asc(representatives.name));
}

export async function listDocuments(opts: { commissionId?: number; kind?: string } = {}) {
  const where = [] as ReturnType<typeof eq>[];
  if (opts.commissionId) where.push(eq(documents.commissionId, opts.commissionId));
  if (opts.kind) where.push(eq(documents.kind, opts.kind));
  return db
    .select()
    .from(documents)
    .where(where.length ? and(...where) : undefined)
    .orderBy(sql`${documents.date} desc nulls last`, desc(documents.id));
}

export async function listGroups() {
  return db.select().from(researchGroups).where(eq(researchGroups.active, true)).orderBy(asc(researchGroups.name));
}

export async function listLabs() {
  return db.select().from(labs).orderBy(asc(labs.name));
}

export async function getNews(slug: string) {
  const [n] = await db.select().from(news).where(and(eq(news.slug, slug), eq(news.status, "publicado")));
  return n ?? null;
}

export async function listNews(limit = 100) {
  return latestNews(limit);
}

export type SearchHit = { kind: string; title: string; url: string; meta?: string; isDemo?: boolean };

/** Busca simples em todo o conteúdo público (somente registros publicados/confirmados). */
export async function siteSearch(raw: string): Promise<SearchHit[]> {
  const q = fold(raw.trim());
  if (q.length < 2) return [];
  const has = (...parts: (string | null | undefined)[]) => fold(parts.filter(Boolean).join(" ")).includes(q);
  const hits: SearchHit[] = [];
  const evs = await db.select().from(events).where(eq(events.status, "publicado")).orderBy(desc(events.startsAt)).limit(1000);
  for (const e of evs) if (has(e.title, e.description, e.responsible, e.organizer, e.location)) hits.push({ kind: e.trainingType ? "Formação discente" : "Evento", title: e.title, url: `/calendario/evento/${e.slug}`, meta: e.startsAt.toISOString().slice(0, 10), isDemo: e.isDemo });
  const dfs = await db.select().from(defenses).where(inArray(defenses.status, ["aprovada", "realizada"])).limit(1000);
  for (const d of dfs) if (has(d.title, d.studentName, d.advisor, d.abstract, d.researchLine)) hits.push({ kind: "Defesa/qualificação", title: `${d.studentName} — ${d.title}`, url: `/defesas/${d.slug}`, meta: d.startsAt.toISOString().slice(0, 10), isDemo: d.isDemo });
  const cls = await db.select({ c: calls, j: journals }).from(calls).leftJoin(journals, eq(journals.id, calls.journalId)).where(eq(calls.status, "confirmada"));
  for (const { c, j } of cls) if (has(c.titleOriginal, c.summaryPt, c.themes.join(" "), j?.title, j?.acronym)) hits.push({ kind: "Chamada de periódico", title: c.titleOriginal, url: `/oportunidades/chamadas/${c.slug}`, meta: j?.title, isDemo: c.isDemo });
  const js = await db.select().from(journals);
  for (const j of js) if (has(j.title, j.acronym, j.issn, j.eissn, j.publisher)) hits.push({ kind: "Periódico", title: j.title, url: `/oportunidades/periodicos/${j.id}`, meta: j.publisher ?? undefined });
  const cgs = await db.select().from(congresses);
  for (const c of cgs) if (has(c.name, c.acronym, c.organizer, c.themes.join(" "))) hits.push({ kind: "Congresso", title: [c.acronym, c.name].filter(Boolean).join(" — "), url: `/congressos/${c.slug}`, meta: c.organizer ?? undefined, isDemo: c.isDemo });
  const ops = await db.select().from(opportunities).where(eq(opportunities.status, "publicado"));
  for (const o of ops) {
    const intl = o.international || INTERNATIONAL_KINDS.has(o.kind);
    if (has(o.title, o.funder, o.description)) hits.push({ kind: intl ? "Internacionalização" : "Edital ou bolsa", title: o.title, url: intl ? `/internacionalizacao#oportunidade-${o.id}` : `/editais#edital-${o.id}`, meta: o.funder ?? undefined, isDemo: o.isDemo });
  }
  const ns = await db.select().from(news).where(eq(news.status, "publicado"));
  for (const n of ns) if (has(n.title, n.summary, n.body)) hits.push({ kind: "Notícia", title: n.title, url: `/noticias/${n.slug}`, isDemo: n.isDemo });
  const gs = await db.select().from(researchGroups).where(eq(researchGroups.active, true));
  for (const g of gs) if (has(g.name, g.leader, g.description)) hits.push({ kind: "Grupo de pesquisa", title: g.name, url: `/grupos#${g.slug}`, isDemo: g.isDemo });
  const ls = await db.select().from(labs);
  for (const l of ls) if (has(l.name, l.acronym, l.description, l.software.join(" "))) hits.push({ kind: "Laboratório", title: l.name, url: `/laboratorios#${l.slug}`, isDemo: l.isDemo });
  const cms = await db.select().from(commissions).where(eq(commissions.active, true));
  for (const c of cms) if (has(c.name, c.description, c.activities)) hits.push({ kind: "Comissão", title: c.name, url: `/representacao/${c.slug}`, isDemo: c.isDemo });
  return hits.slice(0, 200);
}

export async function radarCounts() {
  const [r] = await db
    .select({
      confirmed: sql<number>`count(*) filter (where ${calls.status} = 'confirmada' and ${calls.callType} <> 'fluxo_continuo')::int`,
      continuous: sql<number>`count(*) filter (where ${calls.status} = 'confirmada' and ${calls.callType} = 'fluxo_continuo')::int`,
      review: sql<number>`count(*) filter (where ${calls.status} = 'pendente_revisao')::int`,
    })
    .from(calls);
  return r ?? { confirmed: 0, continuous: 0, review: 0 };
}
