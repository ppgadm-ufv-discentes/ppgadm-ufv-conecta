/** Endereço público do portal (usado em links absolutos, ICS, e-mails e SEO). */
export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** E-mail público de contato da representação discente (variável CONTACT_EMAIL). */
export function contactEmail(): string | null {
  const e = process.env.CONTACT_EMAIL?.trim();
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
}

export const SITE_NAME = "PPGADM UFV Conecta";
export const SITE_DESCRIPTION =
  "Portal de integração acadêmica e científica da comunidade do PPGADM/UFV: calendário, defesas, chamadas de periódicos, congressos, editais e formação discente. Iniciativa da representação discente.";
