"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { calls, history, researchLines, suggestions } from "@/db/schema";
import { can } from "@/lib/auth/permissions";
import { audit, requirePermission } from "@/lib/auth/session";
import { APC_STATUS, CALL_TYPES, THEMATIC_AREAS } from "@/lib/catalog";
import { isIsoDate } from "@/lib/dates";
import { classifyAreas, lineAdherence } from "@/lib/monitor/extract";
import { isHttpUrl, normalizeUrl, parseTags, sha1, slugify } from "@/lib/text";

export type CallFormState = { ok: boolean; message: string; errors: Record<string, string> };

const AREAS = new Set(THEMATIC_AREAS.map((a) => a.slug));

function readCallForm(form: FormData) {
  const errors: Record<string, string> = {};
  const s = (k: string) => String(form.get(k) ?? "").trim();
  const title = s("titleOriginal");
  if (title.length < 5) errors.titleOriginal = "Informe o título original da chamada.";
  const callUrl = s("callUrl");
  if (!isHttpUrl(callUrl)) errors.callUrl = "Informe o link oficial da chamada (http/https).";
  const submissionUrl = s("submissionUrl");
  if (submissionUrl && !isHttpUrl(submissionUrl)) errors.submissionUrl = "Link inválido.";
  const deadline = s("deadline");
  if (deadline && !isIsoDate(deadline)) errors.deadline = "Data inválida.";
  const openingDate = s("openingDate");
  if (openingDate && !isIsoDate(openingDate)) errors.openingDate = "Data inválida.";
  const year = s("publicationYear");
  if (year && !/^20\d{2}$/.test(year)) errors.publicationYear = "Ano inválido.";
  const callType = s("callType");
  if (!(callType in CALL_TYPES)) errors.callType = "Escolha o tipo.";
  const apcStatus = s("apcStatus") || "nao_informado";
  if (!(apcStatus in APC_STATUS)) errors.apcStatus = "Opção inválida.";
  const journalId = s("journalId");
  const values = {
    titleOriginal: title.slice(0, 500),
    summaryPt: s("summaryPt") || null,
    callType,
    scope: s("scope") === "nacional" || s("scope") === "internacional" ? s("scope") : null,
    languages: parseTags(s("languages")).map((l) => l.toLowerCase().slice(0, 5)),
    openingDate: openingDate || null,
    deadline: deadline || null,
    publicationYear: year ? Number(year) : null,
    callUrl,
    submissionUrl: submissionUrl || null,
    apcStatus,
    apcDetails: s("apcDetails") || null,
    themes: parseTags(s("themes")).slice(0, 20),
    areas: form.getAll("areas").map(String).filter((a) => AREAS.has(a)),
    journalId: journalId ? Number(journalId) : null,
  };
  return { values, errors };
}

/** Salva edições do revisor e trava os campos alterados (o monitoramento não os sobrescreve). */
export async function saveCall(_prev: CallFormState, form: FormData): Promise<CallFormState> {
  const user = await requirePermission("radar.review");
  const id = Number(form.get("id"));
  const [c] = await db.select().from(calls).where(eq(calls.id, id));
  if (!c) return { ok: false, message: "Chamada não encontrada.", errors: {} };
  const { values, errors } = readCallForm(form);
  if (Object.keys(errors).length) return { ok: false, message: "Revise os campos indicados.", errors };
  const changed = Object.keys(values).filter((k) => JSON.stringify((values as Record<string, unknown>)[k]) !== JSON.stringify((c as Record<string, unknown>)[k]));
  const locked = [...new Set([...(c.lockedFields ?? []), ...changed])];
  const patch: Record<string, unknown> = { ...values, lockedFields: locked, updatedAt: new Date() };
  if (changed.includes("summaryPt")) patch.summarySource = "manual";
  if (changed.includes("titleOriginal") || changed.includes("summaryPt") || changed.includes("themes")) {
    const lines = await db.select().from(researchLines);
    const text = `${values.summaryPt ?? ""} ${values.themes.join(" ")}`;
    if (!changed.includes("areas") && !values.areas.length) patch.areas = classifyAreas(values.titleOriginal, text);
    const adh = lineAdherence(values.titleOriginal, text, lines.map((l) => ({ slug: l.slug, keywords: l.keywords })));
    patch.lineAdherence = adh;
    patch.adherenceScore = adh[0]?.score ?? 0;
  }
  if (changed.includes("deadline") && c.deadline && values.deadline && values.deadline > c.deadline) patch.extended = true;
  await db.update(calls).set(patch).where(eq(calls.id, id));
  if (changed.length) {
    await db.insert(history).values({
      entity: "call",
      entityId: id,
      changeType: changed.includes("deadline") ? "prazo_alterado" : "conteudo_alterado",
      oldValue: Object.fromEntries(changed.map((k) => [k, (c as Record<string, unknown>)[k]])) as never,
      newValue: Object.fromEntries(changed.map((k) => [k, (values as Record<string, unknown>)[k]])) as never,
      userId: user.id,
      note: "Edição manual no painel",
    });
  }
  await audit(user.id, "editar", "chamadas", id, { campos: changed });
  revalidatePath("/", "layout");
  return { ok: true, message: changed.length ? `Alterações salvas (${changed.length} campo(s) travado(s) contra sobrescrita automática).` : "Nenhuma alteração.", errors: {} };
}

/** Muda a situação: confirmar (publicar), descartar, arquivar ou devolver para verificação. */
export async function setCallStatus(form: FormData) {
  const user = await requirePermission("radar.review");
  const id = Number(form.get("id"));
  const target = String(form.get("status"));
  const note = String(form.get("note") ?? "").trim().slice(0, 500) || null;
  const [c] = await db.select().from(calls).where(eq(calls.id, id));
  if (!c || !["confirmada", "descartada", "arquivada", "pendente_revisao"].includes(target)) redirect("/admin/chamadas");
  if (target === "confirmada" && c.callType !== "fluxo_continuo" && !c.deadline) redirect(`/admin/chamadas/${id}?erro=prazo`);
  const patch: Partial<typeof calls.$inferInsert> = { status: target, updatedAt: new Date() };
  if (target === "confirmada") {
    patch.approvedBy = user.id;
    patch.approvedAt = new Date();
    patch.reviewReasons = [];
  }
  await db.update(calls).set(patch).where(eq(calls.id, id));
  await db.insert(history).values({ entity: "call", entityId: id, changeType: target === "confirmada" ? "aprovada" : target === "arquivada" ? "arquivada" : "status_alterado", oldValue: c.status as never, newValue: target as never, userId: user.id, note });
  await audit(user.id, `chamada_${target}`, "chamadas", id, note ? { note } : undefined);
  revalidatePath("/", "layout");
  redirect(`/admin/chamadas/${id}?ok=${target}`);
}

/** Cadastro manual de chamada (ex.: a partir de sugestão ou de divulgação por e-mail). */
export async function createCall(_prev: CallFormState, form: FormData): Promise<CallFormState> {
  const user = await requirePermission("radar.review");
  const { values, errors } = readCallForm(form);
  if (Object.keys(errors).length) return { ok: false, message: "Revise os campos indicados.", errors };
  const fingerprint = sha1(normalizeUrl(values.callUrl));
  const [dup] = await db.select({ id: calls.id }).from(calls).where(eq(calls.fingerprint, fingerprint));
  if (dup) return { ok: false, message: `Esta chamada já está cadastrada (registro #${dup.id}).`, errors: { callUrl: "Link já cadastrado." } };
  const lines = await db.select().from(researchLines);
  const text = `${values.summaryPt ?? ""} ${values.themes.join(" ")}`;
  const adh = lineAdherence(values.titleOriginal, text, lines.map((l) => ({ slug: l.slug, keywords: l.keywords })));
  const verified = form.get("verified") === "on";
  const status = verified && (values.deadline || values.callType === "fluxo_continuo") ? "confirmada" : "pendente_revisao";
  const [row] = await db
    .insert(calls)
    .values({
      ...values,
      areas: values.areas.length ? values.areas : classifyAreas(values.titleOriginal, text),
      lineAdherence: adh,
      adherenceScore: adh[0]?.score ?? 0,
      summarySource: values.summaryPt ? "manual" : null,
      slug: `${slugify(values.titleOriginal, 60)}-${fingerprint.slice(0, 6)}`,
      fingerprint,
      status,
      reviewReasons: status === "confirmada" ? [] : ["Cadastro manual aguardando conferência do prazo no link oficial"],
      lockedFields: Object.keys(values),
      evidence: { sourceUrl: values.callUrl, sourceOfficial: verified, fetchedAt: new Date().toISOString() },
      approvedBy: status === "confirmada" ? user.id : null,
      approvedAt: status === "confirmada" ? new Date() : null,
      lastVerifiedAt: new Date(),
      lastChangedAt: new Date(),
    })
    .returning({ id: calls.id });
  await db.insert(history).values({ entity: "call", entityId: row.id, changeType: "criada", newValue: { status } as never, userId: user.id, note: "Cadastro manual" });
  await audit(user.id, "criar", "chamadas", row.id);
  const sug = Number(form.get("fromSuggestion"));
  if (sug && can(user.role, "suggestions.review")) {
    await db
      .update(suggestions)
      .set({ status: "aprovada", createdEntity: "chamadas", createdEntityId: row.id, reviewedBy: user.id, reviewedAt: new Date() })
      .where(eq(suggestions.id, sug));
  }
  revalidatePath("/", "layout");
  redirect(`/admin/chamadas/${row.id}?ok=criada`);
}
