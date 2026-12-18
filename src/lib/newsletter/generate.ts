/**
 * Boletim "PPGADM em Agenda" — versões semanal e mensal, com personalização por interesses.
 */
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { calls, concursos, congresses, defenses, events, journals, newsletterEditions, opportunities, subscribers, type SubscriberInterests } from "@/db/schema";
import { AREA_NAME, CALL_TYPES, DEFENSE_KINDS, LEVELS } from "@/lib/catalog";
import { getClassifications } from "@/lib/classification/service";
import { addDaysIso, daysUntil, describeDaysLeft, formatDateIso, formatDateTime, startOfDayUtc, todayIso } from "@/lib/dates";
import { escapeHtml } from "@/lib/text";
import { emailConfigured, sendMail } from "./email";

export type Period = "semanal" | "mensal";

/** Edições visíveis ao público (prévias geradas no painel ficam restritas à equipe). */
export const PUBLIC_EDITION_STATUS = ["enviado", "envio_desativado"];

type Entry = { title: string; meta: string; url: string; areas?: string[]; category: string; isDemo?: boolean };
type Section = { key: string; title: string; entries: Entry[] };

export type EditionData = { period: Period; start: string; end: string; sections: Section[] };

export async function collectEdition(period: Period, now = new Date()): Promise<EditionData> {
  const today = todayIso(now);
  const span = period === "semanal" ? 7 : 30;
  const end = addDaysIso(today, span);
  const since = new Date(now.getTime() - span * 86_400_000);
  const site = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

  const newCalls = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(and(eq(calls.status, "confirmada"), gte(calls.firstSeenAt, since)));
  const cls = await getClassifications(newCalls.map((r) => r.j?.id).filter(Boolean) as number[]);
  const rank = (lvl?: string) => ["MB", "B", "R", "F", "NC"].indexOf(lvl ?? "NC");
  newCalls.sort((a, b) => rank(cls.get(a.j?.id ?? -1)?.level) - rank(cls.get(b.j?.id ?? -1)?.level));

  const deadlines = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(and(eq(calls.status, "confirmada"), isNotNull(calls.deadline), gte(calls.deadline, today), lte(calls.deadline, addDaysIso(today, period === "semanal" ? 15 : 30))))
    .orderBy(asc(calls.deadline));

  const cong = await db
    .select()
    .from(congresses)
    .where(and(eq(congresses.status, "confirmado"), isNotNull(congresses.submissionDeadline), gte(congresses.submissionDeadline, today)))
    .orderBy(asc(congresses.submissionDeadline));

  const bancas = await db
    .select()
    .from(defenses)
    .where(and(inArray(defenses.status, ["aprovada"]), gte(defenses.startsAt, startOfDayUtc(today)), lte(defenses.startsAt, startOfDayUtc(end))))
    .orderBy(asc(defenses.startsAt));

  const cursos = await db
    .select()
    .from(events)
    .where(and(eq(events.status, "publicado"), eq(events.categorySlug, "cursos"), gte(events.startsAt, startOfDayUtc(today)), lte(events.startsAt, startOfDayUtc(end))))
    .orderBy(asc(events.startsAt));

  const editais = await db
    .select()
    .from(opportunities)
    .where(and(eq(opportunities.status, "publicado"), gte(opportunities.deadline, today)))
    .orderBy(asc(opportunities.deadline));

  const conc = (await db.select().from(concursos).where(and(eq(concursos.status, "publicado"), eq(concursos.stage, "edital_publicado"), gte(concursos.registrationEnd, today)))).sort((a, b) => (a.registrationEnd ?? "").localeCompare(b.registrationEnd ?? "")).slice(0, 25);

  const level = (jid?: number | null) => {
    const l = jid ? cls.get(jid)?.level : undefined;
    return l && l !== "NC" ? `${l} (estimada)` : "sem classificação verificada";
  };

  const sections: Section[] = [
    {
      key: "chamadas",
      title: "Novas chamadas de artigos",
      entries: newCalls.map(({ c, j }) => ({
        title: c.titleOriginal,
        meta: `${j?.title ?? "Periódico não identificado"} • ${CALL_TYPES[c.callType] ?? c.callType} • Área 27: ${level(j?.id)} • Prazo: ${c.deadline ? formatDateIso(c.deadline) : "fluxo contínuo/não informado"}`,
        url: `${site}/oportunidades/chamadas/${c.slug}`,
        areas: c.areas,
        category: "chamadas-periodicos",
        isDemo: c.isDemo,
      })),
    },
    {
      key: "congressos",
      title: "Congressos com submissões abertas",
      entries: cong.map((c) => ({
        title: [c.acronym || c.name, c.edition].filter(Boolean).join(" "),
        meta: `Submissões até ${formatDateIso(c.submissionDeadline)} (${describeDaysLeft(daysUntil(c.submissionDeadline!))})${c.city ? ` • ${c.city}` : ""}`,
        url: `${site}/congressos/${c.slug}`,
        category: "congressos",
        isDemo: c.isDemo,
      })),
    },
    {
      key: "prazos",
      title: "Prazos próximos",
      entries: deadlines.map(({ c, j }) => ({
        title: c.titleOriginal,
        meta: `${formatDateIso(c.deadline)} — ${describeDaysLeft(daysUntil(c.deadline!))} • ${j?.title ?? ""}`,
        url: `${site}/oportunidades/chamadas/${c.slug}`,
        areas: c.areas,
        category: "prazos-artigos",
        isDemo: c.isDemo,
      })),
    },
    {
      key: "bancas",
      title: "Defesas e qualificações",
      entries: bancas.map((d) => ({
        title: `${DEFENSE_KINDS[d.kind]?.label ?? "Banca"} — ${d.studentName}`,
        meta: `${formatDateTime(d.startsAt, { weekday: true })} • ${d.title}`,
        url: `${site}/defesas/${d.slug}`,
        category: DEFENSE_KINDS[d.kind]?.category ?? "defesas",
        isDemo: d.isDemo,
      })),
    },
    {
      key: "cursos",
      title: "Cursos e oficinas",
      entries: cursos.map((e) => ({ title: e.title, meta: formatDateTime(e.startsAt, { weekday: true }), url: `${site}/calendario/evento/${e.slug}`, category: "cursos", isDemo: e.isDemo })),
    },
    {
      key: "editais",
      title: "Editais e oportunidades",
      entries: editais.map((o) => ({ title: o.title, meta: `${o.funder ?? ""} • prazo ${formatDateIso(o.deadline)}`, url: o.international ? `${site}/internacionalizacao#oportunidade-${o.id}` : `${site}/editais#edital-${o.id}`, category: o.international ? "internacionalizacao" : "editais", isDemo: o.isDemo })),
    },
    {
      key: "concursos",
      title: "Concursos e seleções com inscrições abertas",
      entries: conc.map((c) => ({
        title: `${c.institution}: ${c.title}`,
        meta: [c.uf, c.vacancies ? `${c.vacancies} vaga(s)` : null, `inscrições até ${formatDateIso(c.registrationEnd)}`, c.confirmedOfficial ? null : "não confirmado no edital oficial"].filter(Boolean).join(" • "),
        url: `${site}/concursos/${c.slug}`,
        category: "concursos",
        isDemo: c.isDemo,
      })),
    },
  ];
  void LEVELS;
  void AREA_NAME;
  return { period, start: today, end, sections };
}

export function personalize(data: EditionData, interests: SubscriberInterests | null): EditionData {
  if (!interests || (!interests.areas.length && !interests.categories.length)) return data;
  return {
    ...data,
    sections: data.sections.map((s) => ({
      ...s,
      entries: s.entries.filter((e) => {
        const catOk = !interests.categories.length || interests.categories.includes(e.category);
        const areaOk = !interests.areas.length || !e.areas || !e.areas.length || e.areas.some((a) => interests.areas.includes(a));
        return catOk && areaOk;
      }),
    })),
  };
}

export function renderEdition(data: EditionData, opts: { unsubscribeUrl?: string; manageUrl?: string } = {}) {
  const site = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const label = data.period === "semanal" ? "edição semanal" : "edição mensal";
  const subject = `PPGADM em Agenda — ${label} (${formatDateIso(data.start)} a ${formatDateIso(data.end)})`;
  const sectionsHtml = data.sections
    .filter((s) => s.entries.length)
    .map(
      (s) => `<h2 style="font:600 17px Arial,sans-serif;color:#00675D;border-bottom:1px solid #ddd;padding-bottom:6px;margin:28px 0 10px">${escapeHtml(s.title)}</h2>
${s.entries
  .slice(0, 15)
  .map(
    (e) => `<p style="margin:0 0 12px;font:14px/1.45 Arial,sans-serif;color:#222"><a href="${escapeHtml(e.url)}" style="color:#1050A0;font-weight:600">${escapeHtml(e.title)}</a>${e.isDemo ? ' <span style="color:#8a6d00">[demonstrativo]</span>' : ""}<br><span style="color:#555;font-size:13px">${escapeHtml(e.meta)}</span></p>`,
  )
  .join("\n")}`,
    )
    .join("\n");
  const empty = data.sections.every((s) => !s.entries.length);
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f4f4"><div style="max-width:640px;margin:0 auto;background:#fff;padding:28px 28px 20px">
<p style="margin:0;font:600 12px Arial,sans-serif;color:#00675D;letter-spacing:.04em;text-transform:uppercase">PPGADM UFV Conecta</p>
<h1 style="margin:6px 0 4px;font:700 24px Arial,sans-serif;color:#1d1d1d">PPGADM em Agenda</h1>
<p style="margin:0;font:13px Arial,sans-serif;color:#555">${escapeHtml(label)} • ${escapeHtml(formatDateIso(data.start, "long"))} a ${escapeHtml(formatDateIso(data.end, "long"))}</p>
${empty ? '<p style="font:14px Arial,sans-serif;color:#333;margin-top:24px">Não há novidades registradas para este período.</p>' : sectionsHtml}
<hr style="border:0;border-top:1px solid #ddd;margin:28px 0 12px">
<p style="font:12px/1.5 Arial,sans-serif;color:#666;margin:0">Classificações MB/B/R/F são estimativas baseadas nas regras da Área 27 (CAPES, 2025–2028) e nas listas importadas; não substituem a avaliação oficial. Iniciativa da representação discente do PPGADM/UFV — não é canal oficial da UFV.<br>
<a href="${site}" style="color:#1050A0">${site.replace(/^https?:\/\//, "")}</a>${opts.manageUrl ? ` • <a href="${escapeHtml(opts.manageUrl)}" style="color:#1050A0">Preferências</a>` : ""}${opts.unsubscribeUrl ? ` • <a href="${escapeHtml(opts.unsubscribeUrl)}" style="color:#1050A0">Cancelar inscrição</a>` : ""}</p>
</div></body></html>`;
  const text = [
    "PPGADM em Agenda — " + label,
    `${formatDateIso(data.start)} a ${formatDateIso(data.end)}`,
    "",
    ...data.sections
      .filter((s) => s.entries.length)
      .flatMap((s) => [s.title.toUpperCase(), ...s.entries.slice(0, 15).map((e) => `- ${e.title}${e.isDemo ? " [demonstrativo]" : ""}\n  ${e.meta}\n  ${e.url}`), ""]),
    "Classificações MB/B/R/F são estimativas (Área 27, CAPES 2025–2028); não substituem a avaliação oficial.",
    opts.unsubscribeUrl ? `Cancelar inscrição: ${opts.unsubscribeUrl}` : "",
  ].join("\n");
  return { subject, html, text };
}

/**
 * Gera a edição (sempre) e envia (somente se houver serviço de e-mail configurado).
 * Chamadas agendadas repetidas (nova tentativa, dois agendadores) reaproveitam a edição publicada
 * nas últimas 20 horas em vez de criar outra; `force` (botão "Enviar agora") ignora essa verificação.
 */
export async function generateAndSend(period: Period, opts: { send?: boolean; now?: Date; force?: boolean } = {}) {
  if (opts.send && !opts.force) {
    const since = new Date((opts.now ?? new Date()).getTime() - RESEND_GUARD_MS);
    const [recent] = await db
      .select()
      .from(newsletterEditions)
      .where(and(eq(newsletterEditions.period, period), inArray(newsletterEditions.status, PUBLIC_EDITION_STATUS), gte(newsletterEditions.generatedAt, since)))
      .limit(1);
    if (recent) return { edition: recent, sent: 0, failed: 0, skipped: 0, duplicate: true, emailEnabled: emailConfigured() };
  }
  const data = await collectEdition(period, opts.now);
  const generic = renderEdition(data);
  const [edition] = await db
    .insert(newsletterEditions)
    .values({ period, periodStart: data.start, periodEnd: data.end, subject: generic.subject, html: generic.html, text: generic.text, status: "gerado" })
    .returning();
  if (!opts.send) return { edition, sent: 0, failed: 0, emailEnabled: emailConfigured() };
  if (!emailConfigured()) {
    await db.update(newsletterEditions).set({ status: "envio_desativado" }).where(eq(newsletterEditions.id, edition.id));
    return { edition, sent: 0, failed: 0, emailEnabled: false };
  }
  const site = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const subs = await db
    .select()
    .from(subscribers)
    .where(and(isNotNull(subscribers.confirmedAt), isNull(subscribers.unsubscribedAt), eq(subscribers.frequency, period)));
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const now = opts.now ?? new Date();
  for (const s of subs) {
    // Evita envio duplicado quando o agendador repete a chamada (nova tentativa, dois agendadores
    // configurados ou "Enviar agora" logo após o envio programado). Também torna seguro repetir
    // um envio que falhou no meio: quem já recebeu é pulado.
    if (s.lastSentAt && now.getTime() - s.lastSentAt.getTime() < RESEND_GUARD_MS) {
      skipped++;
      continue;
    }
    const personal = personalize(data, s.interests);
    const r = renderEdition(personal, { unsubscribeUrl: `${site}/boletim/cancelar?token=${s.token}`, manageUrl: `${site}/boletim/preferencias?token=${s.token}` });
    try {
      await sendMail({ to: s.email, subject: r.subject, html: r.html, text: r.text, headers: { "List-Unsubscribe": `<${site}/boletim/cancelar?token=${s.token}>` } });
      await db.update(subscribers).set({ lastSentAt: new Date() }).where(eq(subscribers.id, s.id));
      sent++;
    } catch (err) {
      failed++;
      console.error(`Falha ao enviar para assinante ${s.id}: ${(err as Error).message}`);
    }
  }
  await db.update(newsletterEditions).set({ status: "enviado", sentAt: new Date(), recipients: sent }).where(eq(newsletterEditions.id, edition.id));
  return { edition, sent, failed, skipped, emailEnabled: true };
}

/** Intervalo mínimo entre dois envios ao mesmo assinante. */
const RESEND_GUARD_MS = 20 * 60 * 60 * 1000;
