"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { audit, getCurrentUser, hashPassword, logout, requireUser, validatePasswordStrength, verifyPassword } from "@/lib/auth/session";

export async function logoutAction() {
  const user = await getCurrentUser();
  if (user) await audit(user.id, "logout");
  await logout();
  redirect("/entrar");
}

export type PwState = { ok: boolean; message: string };

export async function changePasswordAction(_prev: PwState, form: FormData): Promise<PwState> {
  const user = await requireUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!row || !(await verifyPassword(current, row.passwordHash))) return { ok: false, message: "Senha atual incorreta." };
  if (next !== confirm) return { ok: false, message: "A confirmação não corresponde à nova senha." };
  if (next === current) return { ok: false, message: "A nova senha deve ser diferente da atual." };
  const weak = validatePasswordStrength(next);
  if (weak) return { ok: false, message: weak };
  await db.update(users).set({ passwordHash: await hashPassword(next), mustChangePassword: false, updatedAt: new Date() }).where(eq(users.id, user.id));
  // Encerra as demais sessões do usuário; a atual também é renovada no próximo login.
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await audit(user.id, "alterar_senha");
  await logout();
  redirect("/entrar?senha=alterada");
}
