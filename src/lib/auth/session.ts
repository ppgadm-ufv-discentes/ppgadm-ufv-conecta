/**
 * Autenticação por sessão:
 * - senhas com bcrypt (custo 12);
 * - token aleatório de 256 bits no cookie httpOnly/SameSite=Lax/Secure; no banco fica apenas o SHA-256;
 * - expiração de 7 dias com renovação; limitação de tentativas de login por e-mail e IP.
 * Server Actions do Next.js já verificam a origem da requisição (proteção CSRF).
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { auditLog, loginAttempts, sessions, users } from "@/db/schema";
import { verifyPassword } from "./password";
import { can, type Permission } from "./permissions";

export { hashPassword, verifyPassword, validatePasswordStrength } from "./password";

export const SESSION_COOKIE = "ppgadm_sessao";
const SESSION_DAYS = 7;
const MAX_FAILED = 5;
const WINDOW_MIN = 15;
let dummyHash: string | null = null;

function tokenHash(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function hashIp(ip: string | null) {
  if (!ip) return null;
  const salt = process.env.SESSION_SECRET || "ppgadm";
  return crypto.createHash("sha256").update(salt + ip).digest("hex").slice(0, 32);
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null;
}

export async function isRateLimited(email: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MIN * 60_000);
  const ipH = hashIp(await clientIp());
  const [byEmail] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.email, email), eq(loginAttempts.success, false), gt(loginAttempts.createdAt, since)));
  if ((byEmail?.n ?? 0) >= MAX_FAILED) return true;
  if (ipH) {
    const [byIp] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(loginAttempts)
      .where(and(eq(loginAttempts.ipHash, ipH), eq(loginAttempts.success, false), gt(loginAttempts.createdAt, since)));
    if ((byIp?.n ?? 0) >= MAX_FAILED * 4) return true;
  }
  return false;
}

export async function login(emailRaw: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailRaw.trim().toLowerCase();
  if (await isRateLimited(email)) {
    return { ok: false, error: `Muitas tentativas sem sucesso. Aguarde ${WINDOW_MIN} minutos e tente novamente.` };
  }
  const ipH = hashIp(await clientIp());
  const [user] = await db.select().from(users).where(eq(users.email, email));
  // Compara mesmo quando o usuário não existe, para não revelar e-mails cadastrados pelo tempo de resposta.
  dummyHash ??= await bcrypt.hash("senha-ficticia-para-tempo-constante", 12);
  const ok = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  await db.insert(loginAttempts).values({ email, ipHash: ipH, success: !!(ok && user?.active) });
  if (!ok || !user || !user.active) return { ok: false, error: "E-mail ou senha incorretos." };

  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const h = await headers();
  await db.insert(sessions).values({ id: tokenHash(token), userId: user.id, expiresAt, userAgent: h.get("user-agent")?.slice(0, 200) ?? null });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await db.insert(auditLog).values({ userId: user.id, action: "login" });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, tokenHash(token)));
  jar.delete(SESSION_COOKIE);
}

export type CurrentUser = { id: number; name: string; email: string; role: string; commissionId: number | null; mustChangePassword: boolean };

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ s: sessions, u: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, tokenHash(token)), gt(sessions.expiresAt, new Date())));
  if (!row || !row.u.active) return null;
  return { id: row.u.id, name: row.u.name, email: row.u.email, role: row.u.role, commissionId: row.u.commissionId, mustChangePassword: row.u.mustChangePassword };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar");
  return user;
}

export async function requirePermission(perm: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, perm)) redirect("/admin?erro=permissao");
  return user;
}

export async function audit(userId: number | null, action: string, entity?: string, entityId?: string | number | null, details?: unknown) {
  await db.insert(auditLog).values({ userId, action, entity: entity ?? null, entityId: entityId != null ? String(entityId) : null, details: (details ?? null) as never });
}
