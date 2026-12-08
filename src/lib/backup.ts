/**
 * Exportação completa (backup/migração) e restauração em JSON.
 * O formato é independente do provedor: permite migrar entre Supabase, Neon, servidor da UFV etc.
 */
import { getTableColumns, getTableName, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import * as s from "@/db/schema";

/** Ordem respeita as chaves estrangeiras (pais antes dos filhos). */
export const BACKUP_TABLES: PgTable[] = [
  s.users,
  s.settings,
  s.categories,
  s.researchLines,
  s.commissions,
  s.events,
  s.defenses,
  s.researchGroups,
  s.labs,
  s.representatives,
  s.documents,
  s.news,
  s.journals,
  s.indicatorImports,
  s.journalIndicators,
  s.rulesets,
  s.journalClassifications,
  s.evaluationCriteria,
  s.journalCriterionValues,
  s.sources,
  s.calls,
  s.congresses,
  s.opportunities,
  s.history,
  s.monitorRuns,
  s.monitorErrors,
  s.suggestions,
  s.subscribers,
  s.newsletterEditions,
  s.auditLog,
];

export type BackupFile = { format: "ppgadm-conecta-backup"; version: 1; exportedAt: string; tables: Record<string, unknown[]> };

export async function exportAll(opts: { includeSecrets?: boolean } = {}): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {};
  for (const t of BACKUP_TABLES) {
    const name = getTableName(t);
    let rows = (await db.select().from(t)) as Record<string, unknown>[];
    if (!opts.includeSecrets && name === "users") rows = rows.map((r) => ({ ...r, passwordHash: "" }));
    tables[name] = rows;
  }
  return { format: "ppgadm-conecta-backup", version: 1, exportedAt: new Date().toISOString(), tables };
}

function revive(table: PgTable, row: Record<string, unknown>) {
  const cols = getTableColumns(table);
  const out: Record<string, unknown> = {};
  for (const [key, col] of Object.entries(cols)) {
    if (!(key in row)) continue;
    const v = row[key];
    out[key] = col.columnType === "PgTimestamp" && typeof v === "string" ? new Date(v) : v;
  }
  return out;
}

/** Restaura um backup em banco VAZIO ou substitui todo o conteúdo (replace = true). */
export async function restoreAll(file: BackupFile, opts: { replace?: boolean; log?: (m: string) => void } = {}) {
  const log = opts.log ?? console.log;
  if (file.format !== "ppgadm-conecta-backup") throw new Error("Arquivo não é um backup do PPGADM UFV Conecta");
  if (opts.replace) {
    const names = BACKUP_TABLES.map((t) => `"${getTableName(t)}"`).join(", ");
    await db.execute(sql.raw(`TRUNCATE ${names}, "sessions", "login_attempts" RESTART IDENTITY CASCADE`));
  }
  for (const t of BACKUP_TABLES) {
    const name = getTableName(t);
    const rows = (file.tables[name] ?? []) as Record<string, unknown>[];
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200).map((r) => revive(t, r));
      if (batch.length) await db.insert(t).values(batch as never).onConflictDoNothing();
    }
    if ("id" in getTableColumns(t)) {
      await db.execute(sql.raw(`SELECT setval(pg_get_serial_sequence('"${name}"', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM "${name}"), 0), 1), (SELECT COUNT(*) > 0 FROM "${name}"))`));
    }
    log(`${name}: ${rows.length} registro(s)`);
  }
}

/** CSV simples (RFC 4180) para exportações do painel. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    if (v == null) return "";
    let s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
    // Evita que planilhas interpretem textos como fórmulas (injeção de CSV)
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [headers.join(","), ...rows.map((r) => headers.map((h) => cell(r[h])).join(","))].join("\r\n") + "\r\n";
}
