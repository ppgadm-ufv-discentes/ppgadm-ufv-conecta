"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { congresses, history } from "@/db/schema";
import { audit, requirePermission } from "@/lib/auth/session";
import { isIsoDate } from "@/lib/dates";
import { enrichJournal } from "@/lib/monitor/enrich";
import { runMonitor } from "@/lib/monitor/runner";

const DATE_FIELDS = ["submissionDeadline", "resultsDate", "registrationDeadline", "startDate", "endDate"] as const;

/** Aplica as datas detectadas (após conferência humana no site oficial) e, opcionalmente, confirma o congresso. */
export async function applyDetectedDates(form: FormData) {
  const user = await requirePermission("radar.review");
  const id = Number(form.get("recordId"));
  const [c] = await db.select().from(congresses).where(eq(congresses.id, id));
  if (!c) redirect("/admin/congressos");
  const detected = c.detected ?? {};
  const patch: Partial<typeof congresses.$inferInsert> = { updatedAt: new Date() };
  const applied: Record<string, string> = {};
  for (const f of DATE_FIELDS) {
    if (form.get(`apply_${f}`) === "on" && detected[f] && isIsoDate(detected[f].date)) {
      patch[f] = detected[f].date;
      applied[f] = detected[f].date;
    }
  }
  if (form.get("confirm") === "on") {
    patch.status = "confirmado";
    patch.lastVerifiedAt = new Date();
    patch.verificationNotes = `Datas conferidas no site oficial por ${user.name}.`;
  }
  await db.update(congresses).set(patch).where(eq(congresses.id, id));
  await db.insert(history).values({ entity: "congress", entityId: id, changeType: "aprovada", oldValue: Object.fromEntries(Object.keys(applied).map((f) => [f, c[f as keyof typeof c] ?? null])) as never, newValue: applied as never, userId: user.id, note: patch.status === "confirmado" ? "Datas confirmadas" : "Datas aplicadas" });
  await audit(user.id, "aplicar_datas_congresso", "congressos", id, { applied, confirmed: patch.status === "confirmado" });
  revalidatePath("/", "layout");
  redirect(`/admin/congressos/${id}?salvo=1`);
}

/** Executa o monitoramento apenas desta fonte, em segundo plano. */
export async function runSourceNow(form: FormData) {
  const user = await requirePermission("monitor.run");
  const id = Number(form.get("recordId"));
  after(async () => {
    try {
      await runMonitor({ trigger: "manual", userId: user.id, sourceIds: [id] });
    } catch (err) {
      console.error("[runSourceNow]", err);
    }
  });
  await audit(user.id, "executar_fonte", "fontes", id);
  redirect(`/admin/fontes/${id}?executando=1`);
}

/** Atualiza metadados do periódico em fontes abertas (OpenAlex/DOAJ/Crossref), sem sobrescrever edições manuais. */
export async function refreshJournal(form: FormData) {
  const user = await requirePermission("radar.review");
  const id = Number(form.get("recordId"));
  let msg = "ok";
  try {
    const r = await enrichJournal(id);
    msg = r.updated.length ? `atualizados:${r.updated.join(",")}` : "sem-alteracoes";
  } catch (err) {
    msg = "falha";
    console.error("[refreshJournal]", err);
  }
  await audit(user.id, "atualizar_metadados", "periodicos", id, { resultado: msg });
  redirect(`/admin/periodicos/${id}?metadados=${encodeURIComponent(msg)}`);
}
