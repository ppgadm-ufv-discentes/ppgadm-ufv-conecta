/**
 * Envio de e-mails. Provedores suportados (configurados por variáveis de ambiente):
 * - Resend (EMAIL_PROVIDER=resend, RESEND_API_KEY) — plano gratuito com 3.000 e-mails/mês;
 * - SMTP (EMAIL_PROVIDER=smtp, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) — ex.: servidor institucional.
 * Sem configuração, nenhum e-mail é enviado e o sistema informa "envio desativado".
 */
import nodemailer from "nodemailer";

export function emailConfigured(): boolean {
  const p = process.env.EMAIL_PROVIDER;
  if (!process.env.EMAIL_FROM) return false;
  if (p === "resend") return !!process.env.RESEND_API_KEY;
  if (p === "smtp") return !!process.env.SMTP_HOST;
  return false;
}

export type Mail = { to: string; subject: string; html: string; text: string; headers?: Record<string, string> };

export async function sendMail(mail: Mail): Promise<void> {
  if (!emailConfigured()) throw new Error("Serviço de e-mail não configurado (defina EMAIL_PROVIDER, EMAIL_FROM e as credenciais).");
  const from = process.env.EMAIL_FROM!;
  if (process.env.EMAIL_PROVIDER === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text, headers: mail.headers }),
    });
    if (!res.ok) throw new Error(`Resend respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from, to: mail.to, subject: mail.subject, html: mail.html, text: mail.text, headers: mail.headers });
}

/**
 * Aviso interno à equipe (NOTIFY_EMAIL, separado por vírgulas) — ex.: nova sugestão ou falhas no monitoramento.
 * Silencioso quando o e-mail não está configurado; nunca interrompe o fluxo principal.
 */
export async function notifyTeam(subject: string, text: string): Promise<boolean> {
  const to = (process.env.NOTIFY_EMAIL ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  if (!to.length || !emailConfigured()) return false;
  const html = `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`;
  let ok = true;
  for (const addr of to) {
    try {
      await sendMail({ to: addr, subject: `[PPGADM Conecta] ${subject}`, text, html });
    } catch (err) {
      ok = false;
      console.error("[notifyTeam]", (err as Error).message);
    }
  }
  return ok;
}
