/**
 * Calendário integrado: reúne, em um formato único, eventos cadastrados, bancas aprovadas,
 * prazos de chamadas confirmadas, datas confirmadas de congressos e prazos de editais publicados.
 * Nada é duplicado no banco — a integração é feita na leitura, sempre a partir dos registros confirmados.
 */
import { and, eq, gte, inArray, isNotNull, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { calls, categories, concursos, congresses, defenses, events, journals, opportunities } from "@/db/schema";
import { DEFAULT_CATEGORIES, DEFENSE_KINDS, INTERNATIONAL_KINDS, MODALITIES } from "@/lib/catalog";
import { fold } from "@/lib/text";
import { addDaysIso, startOfDayUtc } from "@/lib/dates";

export type CalendarItem = {
  uid: string;
  kind: "evento" | "banca" | "chamada" | "congresso" | "edital" | "concurso";
  id: number;
  title: string;
  category: string;
  start: string; // ISO
  end: string | null; // ISO
  allDay: boolean;
  location: string | null;
  modality: string | null;
  responsible: string | null;
  organizer: string | null;
  description: string | null;
  url: string; // página interna
  externalUrl: string | null;
  registrationUrl: string | null;
  isDeadline: boolean;
  isDemo: boolean;
};

export type CalendarQuery = { from: string; to: string; categories?: string[]; q?: string };

function dateItem(base: Omit<CalendarItem, "start" | "end" | "allDay">, dayIso: string, endIso?: string | null): CalendarItem {
  return {
    ...base,
    start: startOfDayUtc(dayIso).toISOString(),
    end: endIso ? startOfDayUtc(addDaysIso(endIso, 1)).toISOString() : null,
    allDay: true,
  };
}

export function eventItem(e: typeof events.$inferSelect): CalendarItem {
  return {
    uid: `evento-${e.id}`,
    kind: "evento",
    id: e.id,
    title: e.title,
    category: e.categorySlug,
    start: e.startsAt.toISOString(),
    end: e.endsAt?.toISOString() ?? null,
    allDay: e.allDay,
    location: e.location,
    modality: e.modality ? MODALITIES[e.modality] ?? e.modality : null,
    responsible: e.responsible,
    organizer: e.organizer,
    description: e.description,
    url: `/calendario/evento/${e.slug}`,
    externalUrl: e.onlineUrl ?? e.links?.[0]?.url ?? null,
    registrationUrl: e.registrationUrl,
    isDeadline: false,
    isDemo: e.isDemo,
  };
}

export function defenseItem(d: typeof defenses.$inferSelect): CalendarItem {
  const kind = DEFENSE_KINDS[d.kind];
  return {
    uid: `banca-${d.id}`,
    kind: "banca",
    id: d.id,
    title: `${kind?.label ?? "Banca"}: ${d.studentName}`,
    category: kind?.category ?? "defesas",
    start: d.startsAt.toISOString(),
    end: new Date(d.startsAt.getTime() + 2 * 3600_000).toISOString(),
    allDay: false,
    location: d.location,
    modality: d.modality ? MODALITIES[d.modality] ?? d.modality : null,
    responsible: d.advisor ? `Orientação: ${d.advisor}` : null,
    organizer: "PPGADM/UFV",
    description: d.title,
    url: `/defesas/${d.slug}`,
    externalUrl: d.streamUrl,
    registrationUrl: null,
    isDeadline: false,
    isDemo: d.isDemo,
  };
}

/** Item de calendário (dia inteiro) para um prazo — usado nas páginas de chamadas, congressos e editais. */
export function deadlineItem(input: { uid: string; title: string; category: string; date: string; url: string; externalUrl: string | null; description?: string | null; organizer?: string | null; isDemo?: boolean }): CalendarItem {
  return dateItem(
    {
      uid: input.uid,
      kind: "chamada",
      id: 0,
      title: input.title,
      category: input.category,
      location: null,
      modality: null,
      responsible: null,
      organizer: input.organizer ?? null,
      description: input.description ?? null,
      url: input.url,
      externalUrl: input.externalUrl,
      registrationUrl: input.externalUrl,
      isDeadline: true,
      isDemo: !!input.isDemo,
    },
    input.date,
  );
}

export async function getCalendarItems(query: CalendarQuery): Promise<CalendarItem[]> {
  const fromTs = startOfDayUtc(query.from);
  const toTs = startOfDayUtc(addDaysIso(query.to, 1));
  const items: CalendarItem[] = [];

  // Eventos publicados
  const ev = await db
    .select()
    .from(events)
    .where(and(eq(events.status, "publicado"), lte(events.startsAt, toTs), or(gte(events.startsAt, fromTs), gte(events.endsAt, fromTs))));
  for (const e of ev) items.push(eventItem(e));

  // Bancas aprovadas
  const df = await db
    .select()
    .from(defenses)
    .where(and(inArray(defenses.status, ["aprovada", "realizada"]), gte(defenses.startsAt, fromTs), lte(defenses.startsAt, toTs)));
  for (const d of df) items.push(defenseItem(d));

  // Prazos de chamadas confirmadas
  const cl = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(and(eq(calls.status, "confirmada"), isNotNull(calls.deadline), gte(calls.deadline, query.from), lte(calls.deadline, query.to)));
  for (const { c, j } of cl) {
    items.push(
      dateItem(
        {
          uid: `chamada-${c.id}`,
          kind: "chamada",
          id: c.id,
          title: `Prazo: ${c.titleOriginal}${j ? ` (${j.acronym || j.title})` : ""}`,
          category: "prazos-artigos",
          location: null,
          modality: null,
          responsible: null,
          organizer: j?.publisher ?? null,
          description: c.summaryPt,
          url: `/oportunidades/chamadas/${c.slug}`,
          externalUrl: c.callUrl,
          registrationUrl: c.submissionUrl,
          isDeadline: true,
          isDemo: c.isDemo,
        },
        c.deadline!,
      ),
    );
  }
  // Abertura de chamadas (categoria "Chamadas de periódicos")
  const op = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(and(eq(calls.status, "confirmada"), isNotNull(calls.openingDate), gte(calls.openingDate, query.from), lte(calls.openingDate, query.to)));
  for (const { c, j } of op) {
    items.push(
      dateItem(
        {
          uid: `chamada-abertura-${c.id}`,
          kind: "chamada",
          id: c.id,
          title: `Abertura: ${c.titleOriginal}${j ? ` (${j.acronym || j.title})` : ""}`,
          category: "chamadas-periodicos",
          location: null,
          modality: null,
          responsible: null,
          organizer: j?.publisher ?? null,
          description: c.summaryPt,
          url: `/oportunidades/chamadas/${c.slug}`,
          externalUrl: c.callUrl,
          registrationUrl: c.submissionUrl,
          isDeadline: false,
          isDemo: c.isDemo,
        },
        c.openingDate!,
      ),
    );
  }

  // Congressos confirmados
  const cg = await db.select().from(congresses).where(eq(congresses.status, "confirmado"));
  for (const c of cg) {
    const name = [c.acronym || c.name, c.edition].filter(Boolean).join(" ");
    const base = {
      kind: "congresso" as const,
      id: c.id,
      category: "congressos",
      location: [c.city, c.country].filter(Boolean).join(", ") || null,
      modality: c.modality ? MODALITIES[c.modality] ?? c.modality : null,
      responsible: null,
      organizer: c.organizer,
      description: c.themes?.length ? `Áreas temáticas: ${c.themes.join("; ")}` : null,
      url: `/congressos/${c.slug}`,
      externalUrl: c.officialUrl,
      registrationUrl: c.officialUrl,
      isDemo: c.isDemo,
    };
    const inRange = (d: string | null) => !!d && d >= query.from && d <= query.to;
    if (inRange(c.submissionDeadline)) items.push(dateItem({ ...base, uid: `congresso-sub-${c.id}`, title: `Submissões: ${name}`, isDeadline: true }, c.submissionDeadline!));
    if (inRange(c.resultsDate)) items.push(dateItem({ ...base, uid: `congresso-res-${c.id}`, title: `Resultados: ${name}`, isDeadline: false }, c.resultsDate!));
    if (inRange(c.registrationDeadline)) items.push(dateItem({ ...base, uid: `congresso-insc-${c.id}`, title: `Inscrições: ${name}`, isDeadline: true }, c.registrationDeadline!));
    if (c.startDate && c.startDate <= query.to && (c.endDate ?? c.startDate) >= query.from)
      items.push(dateItem({ ...base, uid: `congresso-${c.id}`, title: name, isDeadline: false }, c.startDate, c.endDate ?? c.startDate));
  }

  // Editais publicados
  const ed = await db
    .select()
    .from(opportunities)
    .where(and(eq(opportunities.status, "publicado"), isNotNull(opportunities.deadline), gte(opportunities.deadline, query.from), lte(opportunities.deadline, query.to)));
  for (const o of ed) {
    items.push(
      dateItem(
        {
          uid: `edital-${o.id}`,
          kind: "edital",
          id: o.id,
          title: `Prazo: ${o.title}`,
          category: o.international || INTERNATIONAL_KINDS.has(o.kind) ? "internacionalizacao" : "editais",
          location: null,
          modality: null,
          responsible: null,
          organizer: o.funder,
          description: o.description,
          url: o.international || INTERNATIONAL_KINDS.has(o.kind) ? `/internacionalizacao#oportunidade-${o.id}` : `/editais#edital-${o.id}`,
          externalUrl: o.officialUrl,
          registrationUrl: o.officialUrl,
          isDeadline: true,
          isDemo: o.isDemo,
        },
        o.deadline!,
      ),
    );
  }

  // Concursos publicados: abertura, fim da isenção, encerramento das inscrições, provas e outras etapas
  const cc = await db.select().from(concursos).where(eq(concursos.status, "publicado"));
  for (const c of cc) for (const it of concursoItems(c)) if (it.start.slice(0, 10) >= query.from && it.start.slice(0, 10) <= query.to) items.push(it);

  let out = items;
  if (query.categories?.length) out = out.filter((i) => query.categories!.includes(i.category));
  if (query.q?.trim()) {
    const q = fold(query.q.trim());
    out = out.filter((i) => fold([i.title, i.description, i.location, i.organizer, i.responsible].filter(Boolean).join(" ")).includes(q));
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** Datas de um concurso como itens do calendário (usado também na página do concurso). */
export function concursoItems(c: typeof concursos.$inferSelect): CalendarItem[] {
  const name = `${c.institution}: ${c.title}`;
  const base = {
    kind: "concurso" as const,
    id: c.id,
    category: "concursos",
    location: c.municipality ? `${c.municipality}${c.uf ? `/${c.uf}` : ""}` : c.uf,
    modality: null,
    responsible: null,
    organizer: c.organizer,
    description: [c.summary, c.confirmedOfficial ? null : "Atenção: dados ainda não confirmados no edital oficial."].filter(Boolean).join("\n\n") || null,
    url: `/concursos/${c.slug}`,
    externalUrl: c.editalUrl ?? c.officialUrl,
    registrationUrl: c.registrationUrl,
    isDemo: c.isDemo,
  };
  const out: CalendarItem[] = [];
  if (c.registrationStart) out.push(dateItem({ ...base, uid: `concurso-abre-${c.id}`, title: `Abertura das inscrições — ${name}`, isDeadline: false }, c.registrationStart));
  if (c.exemptionEnd) out.push(dateItem({ ...base, uid: `concurso-isencao-${c.id}`, title: `Fim do prazo de isenção — ${name}`, isDeadline: true }, c.exemptionEnd));
  if (c.registrationEnd) out.push(dateItem({ ...base, uid: `concurso-fim-${c.id}`, title: `Encerramento das inscrições — ${name}`, isDeadline: true }, c.registrationEnd));
  if (c.examDate) out.push(dateItem({ ...base, uid: `concurso-prova-${c.id}`, title: `Provas — ${name}`, isDeadline: false }, c.examDate));
  for (const [i, d] of (c.otherDates ?? []).entries()) if (d.date) out.push(dateItem({ ...base, uid: `concurso-etapa-${c.id}-${i}`, title: `${d.label} — ${name}`, isDeadline: false }, d.date));
  return out;
}

export async function getCategories() {
  const rows = await db.select().from(categories).where(eq(categories.active, true)).orderBy(categories.sort);
  if (rows.length) return rows.map((r) => ({ slug: r.slug, name: r.name, color: r.color, description: r.description }));
  return DEFAULT_CATEGORIES.map((c) => ({ ...c, description: null as string | null }));
}
