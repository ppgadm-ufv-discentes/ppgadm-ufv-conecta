import crypto from "node:crypto";

/**
 * Autoriza chamadas do agendador externo (GitHub Actions, cron-job.org, Vercel Cron).
 * Aceita "Authorization: Bearer <CRON_SECRET>". Sem CRON_SECRET configurado, a rota fica desativada.
 */
export function checkCronAuth(req: Request): { ok: true } | { ok: false; status: number; error: string } {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return { ok: false, status: 503, error: "CRON_SECRET não configurado (mínimo de 16 caracteres)." };
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  if (!given || !crypto.timingSafeEqual(a, b)) return { ok: false, status: 401, error: "Não autorizado." };
  return { ok: true };
}
