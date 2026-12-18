/**
 * Alertas pessoais de concursos por e-mail (inscritos do boletim que ativaram a opção).
 * Enviados uma vez por dia, após a primeira execução agendada do monitoramento. Sem serviço de e-mail
 * configurado, nada é enviado (e isso é informado no retorno).
 */
import { and, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { concursos, history, settings, subscribers, type ConcursoAlertPrefs } from "@/db/schema";
import { addDaysIso, todayIso } from "@/lib/dates";
import { emailConfigured, sendMail } from "@/lib/newsletter/email";
import { siteUrl } from "@/lib/site";
import { escapeHtml } from "@/lib/text";
import { FEDERAL_EDUCATION_TYPES } from "./catalog";
import { overallCompat, standardProfile } from "./compat";
import { compatInput } from "./queries";

const KEY = "concursos_alerts_last";
type Row = typeof concursos.$inferSelect;
export type AlertItem = { kind: string; c: Row; detail: string };

const br = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "");

/** Itens de alerta de um inscrito (função pura sobre os dados carregados; testada). */
export function alertItemsFor(prefs: ConcursoAlertPrefs, data: { published: Row[]; changes: { entityId: number; changeType: string; note: string | null }[]; since: Date; today: string }): AlertItem[] {
  const out: AlertItem[] = [];
  const target = addDaysIso(data.today, prefs.alertDays || 3);
  const matches = (c: Row) => {
    if (prefs.states.length && !(c.uf && prefs.states.includes(c.uf))) return false;
    if (prefs.federalEducation && !FEDERAL_EDUCATION_TYPES.has(c.institutionType)) return false;
    if (prefs.profile && overallCompat(compatInput(c), standardProfile(prefs.profile)).level === "incompativel") return false;
    return true;
  };
  const followed = new Set(prefs.followed);
  for (const c of data.published) {
    const relevant = followed.has(c.id) || matches(c);
    if (prefs.notify.novos && c.approvedAt && c.approvedAt > data.since && !followed.has(c.id) && matches(c) && c.stage === "edital_publicado")
      out.push({ kind: "Novo concurso", c, detail: c.registrationEnd ? `inscrições até ${br(c.registrationEnd)}` : "período de inscrições não informado" });
    if (!relevant) continue;
    if (prefs.notify.isencao && c.exemptionEnd && c.exemptionEnd > data.today && c.exemptionEnd <= target) out.push({ kind: "Isenção termina em breve", c, detail: `pedido de isenção até ${br(c.exemptionEnd)}` });
    if (prefs.notify.encerramento && c.registrationEnd && c.registrationEnd >= data.today && c.registrationEnd <= target && followed.has(c.id))
      out.push({ kind: "Inscrições perto de encerrar", c, detail: `inscrições até ${br(c.registrationEnd)}` });
  }
  const byId = new Map(data.published.map((c) => [c.id, c]));
  for (const h of data.changes) {
    const c = byId.get(h.entityId);
    if (!c || !followed.has(c.id)) continue;
    if (h.changeType === "retificacao" && prefs.notify.retificacoes) out.push({ kind: "Retificação publicada", c, detail: h.note ?? "nova retificação" });
    if ((h.changeType === "prazo_alterado" || h.changeType === "status_alterado") && prefs.notify.prorrogacoes) out.push({ kind: h.changeType === "prazo_alterado" ? "Prazo alterado" : "Situação alterada", c, detail: h.note ?? "" });
  }
  return out;
}

export async function sendConcursoAlerts(opts: { force?: boolean; now?: Date } = {}): Promise<{ sent: number; skipped?: string }> {
  const today = todayIso(opts.now);
  const [last] = await db.select().from(settings).where(eq(settings.key, KEY));
  if (!opts.force && (last?.value as { day?: string } | undefined)?.day === today) return { sent: 0, skipped: "Alertas de hoje já processados" };
  if (!emailConfigured()) return { sent: 0, skipped: "Serviço de e-mail não configurado" };

  const subs = (await db.select().from(subscribers).where(and(isNotNull(subscribers.confirmedAt), isNull(subscribers.unsubscribedAt)))).filter((s) => s.interests.concursos?.enabled);
  await db.insert(settings).values({ key: KEY, value: { day: today } }).onConflictDoUpdate({ target: settings.key, set: { value: { day: today }, updatedAt: new Date() } });
  if (!subs.length) return { sent: 0 };

  const published = await db.select().from(concursos).where(eq(concursos.status, "publicado"));
  const oldest = new Date(Date.now() - 8 * 86_400_000);
  const changes = await db
    .select({ entityId: history.entityId, changeType: history.changeType, note: history.note, createdAt: history.createdAt })
    .from(history)
    .where(and(eq(history.entity, "concurso"), gt(history.createdAt, oldest), inArray(history.changeType, ["retificacao", "prazo_alterado", "status_alterado"])));
  const site = siteUrl().replace(/\/$/, "");
  let sent = 0;
  for (const s of subs) {
    const prefs = s.interests.concursos!;
    const since = prefs.lastAlertAt ? new Date(prefs.lastAlertAt) : new Date(Date.now() - 86_400_000);
    const items = alertItemsFor(prefs, { published, changes: changes.filter((h) => h.createdAt > since), since, today });
    if (!items.length) continue;
    const manage = `${site}/boletim/preferencias?token=${s.token}`;
    const text = [
      "Alertas de concursos — PPGADM UFV Conecta (iniciativa da representação discente)",
      "",
      ...items.map((i) => `${i.kind}: ${i.c.institution} — ${i.c.title} (${i.detail})${i.c.confirmedOfficial ? "" : " [não confirmado no edital oficial]"}\n${site}/concursos/${i.c.slug}`),
      "",
      "Confira sempre o edital oficial.",
      `Alterar ou desativar alertas: ${manage}`,
    ].join("\n");
    const html = `<p style="font:14px Arial,sans-serif">Alertas de concursos — <strong>PPGADM UFV Conecta</strong> (iniciativa da representação discente)</p><ul style="font:14px Arial,sans-serif">${items
      .map((i) => `<li><strong>${escapeHtml(i.kind)}</strong>: <a href="${escapeHtml(`${site}/concursos/${i.c.slug}`)}">${escapeHtml(`${i.c.institution} — ${i.c.title}`)}</a> (${escapeHtml(i.detail)})${i.c.confirmedOfficial ? "" : " <em>não confirmado no edital oficial</em>"}</li>`)
      .join("")}</ul><p style="font:13px Arial,sans-serif;color:#555">Confira sempre o edital oficial. <a href="${escapeHtml(manage)}">Alterar ou desativar alertas</a>.</p>`;
    try {
      await sendMail({ to: s.email, subject: `PPGADM Conecta — ${items.length} alerta(s) de concursos`, text, html });
      sent++;
      await db
        .update(subscribers)
        .set({ interests: { ...s.interests, concursos: { ...prefs, lastAlertAt: new Date().toISOString() } } })
        .where(eq(subscribers.id, s.id));
    } catch (err) {
      console.error("[alertas concursos]", (err as Error).message);
    }
  }
  return { sent };
}
