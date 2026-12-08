"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { newsletterEditions } from "@/db/schema";
import { audit, requirePermission } from "@/lib/auth/session";
import { emailConfigured, sendMail } from "@/lib/newsletter/email";
import { generateAndSend, type Period } from "@/lib/newsletter/generate";

function period(form: FormData): Period {
  return form.get("period") === "mensal" ? "mensal" : "semanal";
}

/** Gera uma edição para conferência, sem enviar. */
export async function generatePreviewAction(form: FormData) {
  const user = await requirePermission("newsletter.manage");
  const p = period(form);
  const r = await generateAndSend(p, { send: false });
  await audit(user.id, "gerar_boletim", "boletim", r.edition.id, { period: p });
  revalidatePath("/admin/boletim");
  redirect(`/admin/boletim?ok=gerada&edicao=${r.edition.id}`);
}

/** Gera e envia agora aos inscritos confirmados da periodicidade escolhida (em segundo plano). */
export async function sendNowAction(form: FormData) {
  const user = await requirePermission("newsletter.manage");
  if (!emailConfigured()) redirect("/admin/boletim?erro=email");
  const p = period(form);
  after(async () => {
    try {
      // force: gera nova edição mesmo que a programada já tenha saído; quem recebeu nas últimas 20 h é pulado.
      await generateAndSend(p, { send: true, force: true });
    } catch (err) {
      console.error("[boletim]", err);
    }
  });
  await audit(user.id, "enviar_boletim", "boletim", null, { period: p });
  redirect("/admin/boletim?ok=enviando");
}

/** Envia uma edição apenas para o e-mail da própria pessoa logada (teste de aparência). */
export async function sendTestAction(form: FormData) {
  const user = await requirePermission("newsletter.manage");
  if (!emailConfigured()) redirect("/admin/boletim?erro=email");
  const id = Number(form.get("recordId"));
  const [ed] = await db.select().from(newsletterEditions).where(eq(newsletterEditions.id, id));
  if (!ed) redirect("/admin/boletim");
  try {
    await sendMail({ to: user.email, subject: `[TESTE] ${ed.subject}`, html: ed.html, text: ed.text });
  } catch (err) {
    console.error("[boletim teste]", err);
    redirect("/admin/boletim?erro=teste");
  }
  await audit(user.id, "teste_boletim", "boletim", id);
  redirect("/admin/boletim?ok=teste");
}

export async function deleteEditionAction(form: FormData) {
  const user = await requirePermission("newsletter.manage");
  const id = Number(form.get("recordId"));
  await db.delete(newsletterEditions).where(and(eq(newsletterEditions.id, id), eq(newsletterEditions.status, "gerado")));
  await audit(user.id, "excluir_previa_boletim", "boletim", id);
  revalidatePath("/admin/boletim");
  redirect("/admin/boletim?ok=excluida");
}
