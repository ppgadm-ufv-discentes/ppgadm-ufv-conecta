"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { suggestions } from "@/db/schema";
import { audit, requirePermission } from "@/lib/auth/session";

const STATUSES = new Set(["pendente", "aprovada", "rejeitada"]);

/** Define a situação de uma sugestão (rejeitar, reabrir, ou marcar como tratada). */
export async function reviewSuggestion(form: FormData) {
  const user = await requirePermission("suggestions.review");
  const id = Number(form.get("recordId"));
  const status = String(form.get("status") ?? "");
  if (!Number.isInteger(id) || !STATUSES.has(status)) redirect("/admin/sugestoes");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  await db
    .update(suggestions)
    .set({ status, reviewNote: note, reviewedBy: status === "pendente" ? null : user.id, reviewedAt: status === "pendente" ? null : new Date() })
    .where(eq(suggestions.id, id));
  await audit(user.id, `sugestao_${status}`, "sugestoes", id, note ? { observacao: note } : undefined);
  revalidatePath("/admin", "layout");
  redirect(`/admin/sugestoes/${id}?ok=${status}`);
}

/** Exclusão definitiva (ex.: pedido do titular dos dados, spam). */
export async function deleteSuggestion(form: FormData) {
  const user = await requirePermission("suggestions.review");
  const id = Number(form.get("recordId"));
  if (!Number.isInteger(id)) redirect("/admin/sugestoes");
  await db.delete(suggestions).where(eq(suggestions.id, id));
  await audit(user.id, "excluir", "sugestoes", id);
  revalidatePath("/admin", "layout");
  redirect("/admin/sugestoes?excluida=1");
}
