"use server";

import crypto from "node:crypto";
import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { audit, requirePermission } from "@/lib/auth/session";
import { ROLES } from "@/lib/catalog";

/** Senha temporária legível (sem caracteres ambíguos), exibida uma única vez. */
function temporaryPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(14);
  let s = "";
  for (const b of bytes) s += alphabet[b % alphabet.length];
  // garante letras e números (regra de força de senha)
  return `${s.slice(0, 7)}-${s.slice(7)}${crypto.randomInt(2, 10)}`;
}

export type UserFormState = { ok: boolean; message: string; errors: Record<string, string>; tempPassword?: string; email?: string };

const CreateSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome.").max(120),
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(200),
  role: z.string().refine((r) => r in ROLES, "Perfil inválido."),
  commissionId: z.number().int().positive().nullable(),
});

export async function createUserAction(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const admin = await requirePermission("users.manage");
  const p = CreateSchema.safeParse({
    name: form.get("name"),
    email: form.get("email"),
    role: form.get("role"),
    commissionId: Number(form.get("commissionId")) || null,
  });
  if (!p.success) {
    const errors: Record<string, string> = {};
    for (const i of p.error.issues) errors[String(i.path[0])] = i.message;
    return { ok: false, message: "Revise os campos indicados.", errors };
  }
  if (p.data.role === "comissao" && !p.data.commissionId) return { ok: false, message: "Revise os campos indicados.", errors: { commissionId: "Escolha a comissão deste responsável." } };
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, p.data.email));
  if (exists) return { ok: false, message: "Já existe um usuário com este e-mail.", errors: { email: "E-mail já cadastrado." } };
  const temp = temporaryPassword();
  const [row] = await db
    .insert(users)
    .values({ ...p.data, commissionId: p.data.role === "comissao" ? p.data.commissionId : null, passwordHash: await hashPassword(temp), mustChangePassword: true })
    .returning({ id: users.id });
  await audit(admin.id, "criar_usuario", "usuarios", row.id, { role: p.data.role });
  revalidatePath("/admin/usuarios");
  return { ok: true, message: "Usuário criado.", errors: {}, tempPassword: temp, email: p.data.email };
}

async function activeAdmins(exceptId: number) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true), ne(users.id, exceptId)));
  return r?.n ?? 0;
}

export async function updateUserAction(form: FormData) {
  const admin = await requirePermission("users.manage");
  const id = Number(form.get("recordId"));
  const role = String(form.get("role") ?? "");
  const active = form.get("active") === "on";
  const commissionId = Number(form.get("commissionId")) || null;
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u || !(role in ROLES)) redirect("/admin/usuarios");
  if (role === "comissao" && !commissionId) redirect(`/admin/usuarios?erro=comissao#u${id}`);
  // Evita ficar sem administrador ativo (inclusive por autodespromoção)
  if (u.role === "admin" && (role !== "admin" || !active) && (await activeAdmins(id)) === 0) redirect(`/admin/usuarios?erro=ultimo-admin#u${id}`);
  if (id === admin.id && !active) redirect(`/admin/usuarios?erro=proprio#u${id}`);
  await db
    .update(users)
    .set({ role, active, commissionId: role === "comissao" ? commissionId : null, updatedAt: new Date() })
    .where(eq(users.id, id));
  if (!active || role !== u.role) await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(admin.id, "alterar_usuario", "usuarios", id, { role, active });
  revalidatePath("/admin/usuarios");
  redirect(`/admin/usuarios?ok=salvo#u${id}`);
}

export async function resetPasswordAction(_prev: UserFormState, form: FormData): Promise<UserFormState> {
  const admin = await requirePermission("users.manage");
  const id = Number(form.get("recordId"));
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return { ok: false, message: "Usuário não encontrado.", errors: {} };
  const temp = temporaryPassword();
  await db.update(users).set({ passwordHash: await hashPassword(temp), mustChangePassword: true, updatedAt: new Date() }).where(eq(users.id, id));
  await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(admin.id, "redefinir_senha", "usuarios", id);
  return { ok: true, message: "Senha redefinida. As sessões abertas deste usuário foram encerradas.", errors: {}, tempPassword: temp, email: u.email };
}
