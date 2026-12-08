"use server";

import { and, eq, not, like, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { users } from "@/db/schema";
import { audit, requirePermission } from "@/lib/auth/session";
import { clearDemoData, DEMO_EMAIL_DOMAIN } from "@/lib/demo";

export async function clearDemoAction(form: FormData) {
  const user = await requirePermission("settings.manage");
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "REMOVER") redirect("/admin/configuracoes?erro=confirmacao#demo");
  // Exige um administrador real antes de remover a conta de demonstração (evita perder o acesso ao painel).
  const [real] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true), not(like(users.email, `%${DEMO_EMAIL_DOMAIN}`))));
  const removeUsers = (real?.n ?? 0) > 0;
  const counts = await clearDemoData({ removeDemoUsers: removeUsers });
  await audit(removeUsers && user.email.endsWith(DEMO_EMAIL_DOMAIN) ? null : user.id, "remover_dados_demo", "configuracoes", null, counts);
  revalidatePath("/", "layout");
  if (removeUsers && user.email.endsWith(DEMO_EMAIL_DOMAIN)) redirect("/entrar");
  redirect(`/admin/configuracoes?ok=${removeUsers ? "demo" : "demo-sem-conta"}#demo`);
}
