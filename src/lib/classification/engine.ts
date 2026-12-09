/**
 * Motor de classificação (função pura, sem acesso a banco) — facilita testes e auditoria.
 */
import type { ClassificationEvidence } from "@/db/schema";
import { betterLevel, LEVEL_ORDER, pointsFor, raiseLevel, type LevelCode, type Rules } from "./rules";

export type IndicatorInput = {
  base: string;
  value: string | null;
  numericValue: number | null;
  referenceYear: number | null;
  sourceUrl: string | null;
  importId: number | null;
  importedAt: string | null;
};

export type SpellRanking = {
  /** Posição percentual do periódico (0 = maior indicador). */
  percentile: number;
  /** Posição calculada pelo fator de impacto (ausente quando a fonte informa só a faixa). */
  rank?: number;
  total?: number;
  /** Faixa já informada pela fonte (ex.: "10% melhores"), quando não há o fator de impacto. */
  bandLabel?: string;
};

/**
 * Lê a faixa do SPELL quando a fonte informa só a posição percentual
 * (ex.: "10% melhores", "Entre os 10% e 40% melhores"). Devolve null para valores numéricos.
 */
export function spellBandFromLabel(value: string | null | undefined): { fromPct: number; toPct: number } | null {
  if (!value) return null;
  const v = value.trim();
  const between = /entre\s+os\s+(\d{1,3})\s*%\s*e\s*(\d{1,3})\s*%/i.exec(v);
  if (between) return { fromPct: Number(between[1]), toPct: Number(between[2]) };
  const top = /^(\d{1,3})\s*%\s*(melhores|superiores)/i.exec(v);
  if (top) return { fromPct: 0, toPct: Number(top[1]) };
  return null;
}

export type ClassificationResult = {
  level: LevelCode | "NC";
  points: number | null;
  decisive: ClassificationEvidence | null;
  candidates: ClassificationEvidence[];
};

export function normalizeCategorical(value: string | null): string {
  if (!value) return "";
  let v = value.toUpperCase().replace(/\s+/g, "").replace(/^ABS/, "");
  // "Q1 (2023)" -> "Q1"
  const q = /^Q([1-4])/.exec(v);
  if (q) return `Q${q[1]}`;
  v = v.replace(/[^A-Z0-9*]/g, "");
  return v;
}

/** Calcula a posição percentual de cada periódico na lista SPELL (maior indicador = 0%). */
export function rankSpell(rows: { journalId: number; value: number }[]): Map<number, SpellRanking> {
  const sorted = [...rows].filter((r) => Number.isFinite(r.value)).sort((a, b) => b.value - a.value);
  const total = sorted.length;
  const out = new Map<number, SpellRanking>();
  let lastValue: number | null = null;
  let lastRank = 0;
  sorted.forEach((row, i) => {
    const rank = lastValue !== null && row.value === lastValue ? lastRank : i + 1;
    lastValue = row.value;
    lastRank = rank;
    const percentile = ((rank - 1) / total) * 100;
    const prev = out.get(row.journalId);
    if (!prev || (prev.rank ?? Infinity) > rank) out.set(row.journalId, { percentile, rank, total });
  });
  return out;
}

export function classify(
  rules: Rules,
  indicators: IndicatorInput[],
  context: { spell?: SpellRanking | null; inScielo: boolean; scieloEvidence?: IndicatorInput | null },
): ClassificationResult {
  const candidates: ClassificationEvidence[] = [];

  for (const base of rules.bases) {
    if (!base.enabled) continue;
    const rows = indicators.filter((i) => i.base === base.key);
    if (!rows.length) continue;

    if (base.type === "categorical") {
      let best: { level: LevelCode | null; row: IndicatorInput } | null = null;
      for (const row of rows) {
        const level = (base.map[normalizeCategorical(row.value)] as LevelCode | undefined) ?? null;
        if (!best || (level && (!best.level || LEVEL_ORDER.indexOf(level) < LEVEL_ORDER.indexOf(best.level)))) {
          best = { level, row };
        }
      }
      if (!best) continue;
      let level = best.level;
      let note: string | undefined = level ? undefined : "Valor não corresponde a nenhum nível do quadro";
      if (level && rules.scieloAdjustment.enabled && rules.scieloAdjustment.scope === "all_bases" && context.inScielo) {
        const adjusted = raiseLevel(level, rules.scieloAdjustment.steps, rules.scieloAdjustment.cap);
        if (adjusted !== level) {
          note = `Ajuste SciELO Brasil: ${level} → ${adjusted}`;
          level = adjusted;
        }
      }
      candidates.push(toEvidence(base.key, best.row, level, note));
    } else {
      const row = rows[0];
      const rank = context.spell;
      if (!rank) {
        candidates.push(toEvidence(base.key, row, null, "Sem posição calculável na lista SPELL importada"));
        continue;
      }
      const band = base.bands.find((b) => rank.percentile >= b.fromPct && rank.percentile < b.toPct) ?? base.bands[base.bands.length - 1];
      let level: LevelCode | null = band.level;
      const bandName = band.label ?? `${band.fromPct}–${band.toPct}%`;
      const parts = [
        rank.rank != null && rank.total != null
          ? `Posição ${rank.rank}/${rank.total} (${rank.percentile.toFixed(1)}%) — faixa "${bandName}"`
          : `Faixa informada pela fonte: "${rank.bandLabel ?? row.value}" — faixa "${bandName}"`,
      ];
      if (band.requiresScielo && !context.inScielo) {
        level = band.levelWithoutScielo ?? null;
        parts.push(`não está na SciELO Brasil: ${band.level} exige SciELO → ${level ?? "sem classificação"}`);
      }
      const adj = rules.scieloAdjustment;
      if (level && adj.enabled && context.inScielo && (adj.scope === "all_bases" || adj.spellBaseKey === base.key)) {
        const adjusted = raiseLevel(level, adj.steps, adj.cap);
        if (adjusted !== level) {
          parts.push(`ajuste SciELO Brasil: ${level} → ${adjusted}`);
          level = adjusted;
        }
      }
      candidates.push(toEvidence(base.key, row, level, parts.join("; ")));
    }
  }

  // Melhor posição entre as bases; em empate, vale a ordem das bases nas regras.
  let decisive: ClassificationEvidence | null = null;
  for (const c of candidates) {
    if (!c.level) continue;
    if (!decisive || betterLevel(c.level as LevelCode, decisive.level as LevelCode) !== decisive.level) decisive = c;
  }
  const level = (decisive?.level as LevelCode | undefined) ?? "NC";
  return {
    level,
    points: level === "NC" ? null : pointsFor(rules, level),
    decisive,
    candidates: context.scieloEvidence
      ? [...candidates, toEvidence("SCIELO", context.scieloEvidence, null, "Presença na SciELO Brasil (usada apenas para ajuste)")]
      : candidates,
  };
}

function toEvidence(base: string, row: IndicatorInput, level: LevelCode | null, note?: string): ClassificationEvidence {
  return {
    base,
    value: row.value ?? (row.numericValue != null ? String(row.numericValue) : ""),
    level,
    referenceYear: row.referenceYear,
    sourceUrl: row.sourceUrl,
    importId: row.importId,
    importedAt: row.importedAt,
    note,
  };
}
