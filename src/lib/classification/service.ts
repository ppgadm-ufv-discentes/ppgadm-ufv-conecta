/**
 * Serviço de classificação: importação de listas oficiais, vínculo com periódicos e cálculo.
 */
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { indicatorImports, journalClassifications, journalIndicators, journals, rulesets } from "@/db/schema";
import { extractIssns, normalizeTitle } from "@/lib/text";
import { classify, rankSpell, spellBandFromLabel, type IndicatorInput, type SpellRanking } from "./engine";
import { AREA27_2025_2028_RULES, AREA27_RULESET_META, parseRules, type Rules } from "./rules";

export async function getActiveRuleset() {
  const [row] = await db.select().from(rulesets).where(eq(rulesets.active, true)).orderBy(desc(rulesets.id)).limit(1);
  return row ?? null;
}

export async function ensureDefaultRuleset() {
  const existing = await getActiveRuleset();
  if (existing) return existing;
  const [row] = await db
    .insert(rulesets)
    .values({ ...AREA27_RULESET_META, rules: AREA27_2025_2028_RULES, active: true })
    .returning();
  return row;
}

export type ImportRow = {
  issn?: string | null;
  eissn?: string | null;
  title?: string | null;
  value?: string | null;
  category?: string | null;
  extra?: Record<string, unknown>;
};

export function parseNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  // "1.234,56" -> 1234.56 ; "1,234" -> 1.234 (vírgula decimal)
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(",", ".");
  const n = Number(s.replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** Cria (ou continua) uma importação. Envie as linhas em lotes para arquivos grandes. */
export async function startImport(input: {
  base: string;
  referenceYear: number | null;
  sourceUrl: string | null;
  fileName: string | null;
  notes?: string | null;
  userId?: number | null;
}) {
  const [row] = await db
    .insert(indicatorImports)
    .values({
      base: input.base,
      referenceYear: input.referenceYear,
      sourceUrl: input.sourceUrl,
      fileName: input.fileName,
      notes: input.notes ?? null,
      importedBy: input.userId ?? null,
      status: "importando",
    })
    .returning();
  return row;
}

export async function appendImportRows(importId: number, rows: ImportRow[]) {
  const [imp] = await db.select().from(indicatorImports).where(eq(indicatorImports.id, importId));
  if (!imp) throw new Error("Importação não encontrada");
  const allJournals = await db.select({ id: journals.id, issn: journals.issn, eissn: journals.eissn, titleNormalized: journals.titleNormalized }).from(journals);
  const byIssn = new Map<string, number>();
  const byTitle = new Map<string, number>();
  for (const j of allJournals) {
    if (j.issn) byIssn.set(j.issn, j.id);
    if (j.eissn) byIssn.set(j.eissn, j.id);
    byTitle.set(j.titleNormalized, j.id);
  }
  const values: (typeof journalIndicators.$inferInsert)[] = [];
  let matched = 0;
  for (const r of rows) {
    const issns = [...extractIssns(r.issn ?? ""), ...extractIssns(r.eissn ?? "")];
    // SJR exporta ISSNs sem hífen: "15406210, 00333352"
    if (!issns.length && r.issn) {
      for (const m of String(r.issn).matchAll(/\b(\d{7}[\dXx])\b/g)) issns.push(`${m[1].slice(0, 4)}-${m[1].slice(4).toUpperCase()}`);
    }
    const uniq = [...new Set(issns)];
    let journalId: number | null = null;
    let matchMethod: string | null = null;
    for (const i of uniq) {
      if (byIssn.has(i)) {
        journalId = byIssn.get(i)!;
        matchMethod = "issn";
        break;
      }
    }
    if (!journalId && r.title) {
      const t = normalizeTitle(r.title);
      if (byTitle.has(t)) {
        journalId = byTitle.get(t)!;
        matchMethod = "titulo";
      }
    }
    if (journalId) matched++;
    const value = imp.base === "SCIELO" ? (r.value?.trim() || "presente") : (r.value?.toString().trim() ?? null);
    values.push({
      journalId,
      importId,
      base: imp.base,
      issnRaw: uniq.join(";") || null,
      titleRaw: r.title?.trim() || null,
      value,
      // Faixas como "Entre os 10% e 40% melhores" não são fator de impacto: ficam sem valor numérico.
      numericValue: imp.base === "SPELL" && !spellBandFromLabel(r.value) ? parseNumber(r.value) : null,
      referenceYear: imp.referenceYear,
      category: r.category?.trim() || null,
      extra: r.extra ?? {},
      sourceUrl: imp.sourceUrl,
      matchMethod,
    });
  }
  for (let i = 0; i < values.length; i += 500) {
    await db.insert(journalIndicators).values(values.slice(i, i + 500));
  }
  await db
    .update(indicatorImports)
    .set({ rowCount: sql`${indicatorImports.rowCount} + ${values.length}`, matchedCount: sql`${indicatorImports.matchedCount} + ${matched}` })
    .where(eq(indicatorImports.id, importId));
  return { inserted: values.length, matched };
}

/** Conclui a importação: torna-a ativa e marca as anteriores da mesma base como substituídas. */
export async function finishImport(importId: number) {
  const [imp] = await db.select().from(indicatorImports).where(eq(indicatorImports.id, importId));
  if (!imp) throw new Error("Importação não encontrada");
  await db
    .update(indicatorImports)
    .set({ status: "substituido" })
    .where(and(eq(indicatorImports.base, imp.base), eq(indicatorImports.status, "ativo")));
  await db.update(indicatorImports).set({ status: "ativo" }).where(eq(indicatorImports.id, importId));
  return recomputeClassifications();
}

/** Vincula linhas de indicadores ainda sem periódico a um periódico recém-cadastrado. */
export async function linkIndicatorsToJournal(journalId: number) {
  const [j] = await db.select().from(journals).where(eq(journals.id, journalId));
  if (!j) return 0;
  const conds = [] as ReturnType<typeof sql>[];
  for (const issn of [j.issn, j.eissn].filter(Boolean) as string[]) conds.push(sql`${journalIndicators.issnRaw} like ${"%" + issn + "%"}`);
  const res = await db
    .update(journalIndicators)
    .set({ journalId, matchMethod: "issn" })
    .where(and(isNull(journalIndicators.journalId), conds.length ? or(...conds) : sql`false`))
    .returning({ id: journalIndicators.id });
  return res.length;
}

/** Recalcula a classificação estimada de todos os periódicos com a regra ativa. */
export async function recomputeClassifications(onlyJournalIds?: number[]) {
  const ruleset = (await getActiveRuleset()) ?? (await ensureDefaultRuleset());
  const rules: Rules = parseRules(ruleset.rules);

  const activeImports = await db.select().from(indicatorImports).where(eq(indicatorImports.status, "ativo"));
  const importIds = activeImports.map((i) => i.id);
  const importedAt = new Map(activeImports.map((i) => [i.id, i.importedAt.toISOString()]));

  const rows = importIds.length
    ? await db.select().from(journalIndicators).where(inArray(journalIndicators.importId, importIds))
    : [];

  // Ranking SPELL considera todos os periódicos da lista importada (inclusive os não cadastrados no portal).
  const spellRows = rows.filter((r) => r.base === "SPELL" && r.numericValue != null);
  const spellRankByRow = rankSpell(spellRows.map((r) => ({ journalId: r.id, value: r.numericValue! })));
  const spellByJournal = new Map<number, SpellRanking>();
  for (const r of spellRows) {
    if (!r.journalId) continue;
    const rk = spellRankByRow.get(r.id);
    const prev = spellByJournal.get(r.journalId);
    if (rk && (!prev || (rk.rank ?? Infinity) < (prev.rank ?? Infinity))) spellByJournal.set(r.journalId, rk);
  }
  // Listas que informam só a faixa (ex.: compilação do Periódicos-ADM): usa a faixa quando não há posição calculada.
  for (const r of rows) {
    if (r.base !== "SPELL" || r.numericValue != null || !r.journalId || spellByJournal.has(r.journalId)) continue;
    const band = spellBandFromLabel(r.value);
    if (band) spellByJournal.set(r.journalId, { percentile: band.fromPct, bandLabel: r.value ?? undefined });
  }

  const byJournal = new Map<number, typeof rows>();
  for (const r of rows) {
    if (!r.journalId) continue;
    if (!byJournal.has(r.journalId)) byJournal.set(r.journalId, []);
    byJournal.get(r.journalId)!.push(r);
  }

  const targetJournals = onlyJournalIds?.length
    ? await db.select({ id: journals.id }).from(journals).where(inArray(journals.id, onlyJournalIds))
    : await db.select({ id: journals.id }).from(journals);

  const pending: (typeof journalClassifications.$inferInsert)[] = [];
  const flush = async () => {
    if (!pending.length) return;
    const batch = pending.splice(0, pending.length);
    await db
      .insert(journalClassifications)
      .values(batch)
      .onConflictDoUpdate({
        target: [journalClassifications.journalId, journalClassifications.rulesetId],
        set: {
          level: sql`excluded.level`,
          points: sql`excluded.points`,
          decisive: sql`excluded.decisive`,
          candidates: sql`excluded.candidates`,
          computedAt: sql`excluded.computed_at`,
        },
      });
  };

  let count = 0;
  for (const { id } of targetJournals) {
    const jr = byJournal.get(id) ?? [];
    const inputs: IndicatorInput[] = jr
      .filter((r) => r.base !== "SCIELO" && r.base !== "QUALIS")
      .map((r) => ({
        base: r.base,
        value: r.value,
        numericValue: r.numericValue,
        referenceYear: r.referenceYear,
        sourceUrl: r.sourceUrl,
        importId: r.importId,
        importedAt: r.importId ? importedAt.get(r.importId) ?? null : null,
      }));
    const scielo = jr.find((r) => r.base === "SCIELO");
    const result = classify(rules, inputs, {
      spell: spellByJournal.get(id) ?? null,
      inScielo: !!scielo,
      scieloEvidence: scielo
        ? {
            base: "SCIELO",
            value: scielo.value,
            numericValue: null,
            referenceYear: scielo.referenceYear,
            sourceUrl: scielo.sourceUrl,
            importId: scielo.importId,
            importedAt: scielo.importId ? importedAt.get(scielo.importId) ?? null : null,
          }
        : null,
    });
    pending.push({ journalId: id, rulesetId: ruleset.id, level: result.level, points: result.points, decisive: result.decisive, candidates: result.candidates, computedAt: new Date() });
    if (pending.length >= 250) await flush();
    count++;
  }
  await flush();
  return { rulesetId: ruleset.id, journals: count };
}

/** Classificação atual (regra ativa) de vários periódicos. */
export async function getClassifications(journalIds: number[]) {
  const ruleset = await getActiveRuleset();
  if (!ruleset || !journalIds.length) return new Map<number, typeof journalClassifications.$inferSelect>();
  const rows = await db
    .select()
    .from(journalClassifications)
    .where(and(eq(journalClassifications.rulesetId, ruleset.id), inArray(journalClassifications.journalId, journalIds)));
  return new Map(rows.map((r) => [r.journalId, r]));
}

/** Qualis de ciclos anteriores (somente exibição; sem equivalência). */
export async function getLegacyQualis(journalId: number) {
  return db
    .select()
    .from(journalIndicators)
    .where(and(eq(journalIndicators.journalId, journalId), eq(journalIndicators.base, "QUALIS")))
    .orderBy(desc(journalIndicators.referenceYear));
}
