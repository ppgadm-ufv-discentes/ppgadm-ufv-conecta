"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { indicatorImports, rulesets } from "@/db/schema";
import { audit, requirePermission } from "@/lib/auth/session";
import { INDICATOR_BASES } from "@/lib/catalog";
import { appendImportRows, finishImport, recomputeClassifications, startImport } from "@/lib/classification/service";
import { RulesSchema } from "@/lib/classification/rules";
import { isIsoDate } from "@/lib/dates";
import { isHttpUrl } from "@/lib/text";

/* ---------------------------- Regras -------------------------------- */

export type RulesFormState = { ok: boolean; message: string; errors: Record<string, string> };

/**
 * Cria uma NOVA versão das regras (as versões anteriores são preservadas, para rastreabilidade
 * das classificações já calculadas). Opcionalmente ativa a nova versão e recalcula tudo.
 */
export async function saveRulesetAction(_prev: RulesFormState, form: FormData): Promise<RulesFormState> {
  const user = await requirePermission("rules.manage");
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const errors: Record<string, string> = {};
  const meta = {
    name: get("name"),
    cycle: get("cycle"),
    area: get("area"),
    documentTitle: get("documentTitle"),
    documentUrl: get("documentUrl") || null,
    documentDate: get("documentDate") || null,
    pageRef: get("pageRef") || null,
    interpretationNotes: get("interpretationNotes") || null,
  };
  for (const k of ["name", "cycle", "area", "documentTitle"] as const) if (!meta[k]) errors[k] = "Campo obrigatório.";
  if (meta.documentUrl && !isHttpUrl(meta.documentUrl)) errors.documentUrl = "Informe um endereço completo (https://…).";
  if (meta.documentDate && !isIsoDate(meta.documentDate)) errors.documentDate = "Data inválida.";
  let parsed: z.infer<typeof RulesSchema> | null = null;
  try {
    const json = JSON.parse(get("rules"));
    const r = RulesSchema.safeParse(json);
    if (r.success) parsed = r.data;
    else errors.rules = r.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`).join(" · ");
  } catch (e) {
    errors.rules = `JSON inválido: ${(e as Error).message}`;
  }
  if (Object.keys(errors).length || !parsed) return { ok: false, message: "Revise os campos indicados. Nenhuma alteração foi gravada.", errors };

  const activate = form.get("activate") === "on";
  const [row] = await db
    .insert(rulesets)
    .values({ ...meta, rules: parsed, active: false, createdBy: user.id })
    .returning({ id: rulesets.id });
  if (activate) await activate_(row.id);
  await audit(user.id, "nova_versao_regras", "classificacao", row.id, { ativada: activate });
  revalidatePath("/", "layout");
  redirect(`/admin/classificacao?ok=${activate ? "regra-ativada" : "regra-salva"}#regras`);
}

async function activate_(id: number) {
  await db.update(rulesets).set({ active: true }).where(eq(rulesets.id, id));
  await db.update(rulesets).set({ active: false }).where(and(ne(rulesets.id, id), eq(rulesets.active, true)));
  after(async () => {
    try {
      await recomputeClassifications();
    } catch (err) {
      console.error("[recompute]", err);
    }
  });
}

export async function activateRulesetAction(form: FormData) {
  const user = await requirePermission("rules.manage");
  const id = Number(form.get("recordId"));
  const [r] = await db.select({ id: rulesets.id }).from(rulesets).where(eq(rulesets.id, id));
  if (!r) redirect("/admin/classificacao");
  await activate_(id);
  await audit(user.id, "ativar_regras", "classificacao", id);
  revalidatePath("/", "layout");
  redirect("/admin/classificacao?ok=regra-ativada#regras");
}

export async function recomputeAction() {
  const user = await requirePermission("indicators.import");
  after(async () => {
    try {
      await recomputeClassifications();
    } catch (err) {
      console.error("[recompute]", err);
    }
  });
  await audit(user.id, "recalcular_classificacao", "classificacao", null);
  revalidatePath("/", "layout");
  redirect("/admin/classificacao?ok=recalculando");
}

/* --------------------------- Importação ----------------------------- */

const StartSchema = z.object({
  base: z.string().refine((b) => b in INDICATOR_BASES, "Base desconhecida"),
  referenceYear: z.number().int().min(1990).max(2100).nullable(),
  sourceUrl: z.string().url().nullable(),
  fileName: z.string().max(200).nullable(),
  notes: z.string().max(1000).nullable(),
});

const RowSchema = z.object({
  issn: z.string().max(200).nullable().optional(),
  eissn: z.string().max(200).nullable().optional(),
  title: z.string().max(500).nullable().optional(),
  value: z.string().max(100).nullable().optional(),
  category: z.string().max(300).nullable().optional(),
});
const RowsSchema = z.array(RowSchema).max(2000);

type ImportResult = { ok: true; id: number } | { ok: false; message: string };

export async function importStartAction(input: z.infer<typeof StartSchema>): Promise<ImportResult> {
  const user = await requirePermission("indicators.import");
  const p = StartSchema.safeParse(input);
  if (!p.success) return { ok: false, message: p.error.issues.map((i) => i.message).join("; ") };
  const imp = await startImport({ ...p.data, userId: user.id });
  return { ok: true, id: imp.id };
}

export async function importAppendAction(importId: number, rows: unknown): Promise<{ ok: boolean; inserted?: number; matched?: number; message?: string }> {
  await requirePermission("indicators.import");
  const p = RowsSchema.safeParse(rows);
  if (!p.success) return { ok: false, message: "Lote inválido." };
  const [imp] = await db.select({ status: indicatorImports.status }).from(indicatorImports).where(eq(indicatorImports.id, importId));
  if (!imp || imp.status !== "importando") return { ok: false, message: "Importação não encontrada ou já concluída." };
  const r = await appendImportRows(importId, p.data);
  return { ok: true, ...r };
}

export async function importFinishAction(importId: number): Promise<{ ok: boolean; message: string }> {
  const user = await requirePermission("indicators.import");
  const [imp] = await db.select().from(indicatorImports).where(eq(indicatorImports.id, importId));
  if (!imp || imp.status !== "importando") return { ok: false, message: "Importação não encontrada ou já concluída." };
  if (imp.rowCount === 0) {
    await db.delete(indicatorImports).where(eq(indicatorImports.id, importId));
    return { ok: false, message: "Nenhuma linha válida foi enviada; a importação foi cancelada." };
  }
  const r = await finishImport(importId);
  await audit(user.id, "importar_lista", "classificacao", importId, { base: imp.base, linhas: imp.rowCount, vinculadas: imp.matchedCount });
  revalidatePath("/", "layout");
  return { ok: true, message: `Lista ${imp.base} importada: ${imp.rowCount} linhas, ${imp.matchedCount} vinculadas a periódicos cadastrados. Classificação recalculada para ${r.journals} periódicos.` };
}

export async function importCancelAction(importId: number) {
  await requirePermission("indicators.import");
  await db.delete(indicatorImports).where(and(eq(indicatorImports.id, importId), eq(indicatorImports.status, "importando")));
}

/** Remove uma importação substituída ou interrompida (as linhas de indicadores são apagadas junto). */
export async function deleteImportAction(form: FormData) {
  const user = await requirePermission("indicators.import");
  const id = Number(form.get("recordId"));
  const [imp] = await db.select().from(indicatorImports).where(eq(indicatorImports.id, id));
  if (!imp) redirect("/admin/classificacao");
  if (imp.status === "ativo") redirect("/admin/classificacao?erro=ativa#listas");
  await db.delete(indicatorImports).where(eq(indicatorImports.id, id));
  await audit(user.id, "excluir_lista", "classificacao", id, { base: imp.base });
  redirect("/admin/classificacao?ok=lista-excluida#listas");
}
