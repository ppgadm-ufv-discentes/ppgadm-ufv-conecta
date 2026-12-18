"use server";

import crypto from "node:crypto";
import { eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { subscribers, type ConcursoAlertPrefs, type SubscriberInterests } from "@/db/schema";
import { STANDARD_PROFILES, UF_NAME } from "@/lib/concursos/catalog";
import { DEFAULT_CATEGORIES, THEMATIC_AREAS } from "@/lib/catalog";
import { emailConfigured, sendMail } from "@/lib/newsletter/email";
import { siteUrl } from "@/lib/site";
import { escapeHtml } from "@/lib/text";

export type FormState = { ok: boolean; message: string; errors: Record<string, string> };

const AREA_SLUGS = new Set(THEMATIC_AREAS.map((a) => a.slug));
const CAT_SLUGS = new Set<string>(DEFAULT_CATEGORIES.map((c) => c.slug));

function readInterests(form: FormData): SubscriberInterests {
  return {
    areas: form.getAll("areas").map(String).filter((a) => AREA_SLUGS.has(a)),
    categories: form.getAll("categories").map(String).filter((c) => CAT_SLUGS.has(c)),
    lines: [],
  };
}

/** Preferências de alertas de concursos (só quando o formulário traz a seção de concursos). */
function readConcursoPrefs(form: FormData, prev?: ConcursoAlertPrefs): ConcursoAlertPrefs | undefined {
  if (!form.get("concursos_form")) return prev;
  const profile = String(form.get("concursos_profile") ?? "");
  const followed = form
    .getAll("concursos_followed")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  const days = Number(form.get("concursos_days"));
  return {
    enabled: form.get("concursos_enabled") === "on",
    profile: STANDARD_PROFILES[profile] ? profile : null,
    states: form.getAll("concursos_states").map(String).filter((u) => UF_NAME[u]),
    federalEducation: form.get("concursos_federal") === "on",
    followed: [...new Set(followed)].slice(0, 50),
    notify: {
      novos: form.get("cn_novos") === "on",
      retificacoes: form.get("cn_retificacoes") === "on",
      prorrogacoes: form.get("cn_prorrogacoes") === "on",
      isencao: form.get("cn_isencao") === "on",
      encerramento: form.get("cn_encerramento") === "on",
    },
    alertDays: [1, 3, 7, 15].includes(days) ? days : 3,
    lastAlertAt: prev?.lastAlertAt ?? null,
  };
}

const newToken = () => crypto.randomBytes(24).toString("base64url");

const SubscribeSchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(200),
  name: z.string().trim().max(120).optional(),
  frequency: z.enum(["semanal", "mensal"]),
  consent: z.literal("on", { errorMap: () => ({ message: "É preciso autorizar o envio para se inscrever." }) }),
});

async function sendConfirmation(email: string, token: string, alreadyConfirmed: boolean) {
  const site = siteUrl();
  if (alreadyConfirmed) {
    const url = `${site}/boletim/preferencias?token=${token}`;
    await sendMail({
      to: email,
      subject: "PPGADM em Agenda — suas preferências",
      text: `Este e-mail já está inscrito no boletim PPGADM em Agenda.\n\nPara alterar interesses, frequência ou cancelar a inscrição, acesse:\n${url}\n\nSe você não fez esta solicitação, ignore esta mensagem.`,
      html: `<p>Este e-mail já está inscrito no boletim <strong>PPGADM em Agenda</strong>.</p><p><a href="${escapeHtml(url)}">Alterar preferências ou cancelar a inscrição</a></p><p style="color:#666">Se você não fez esta solicitação, ignore esta mensagem.</p>`,
    });
    return;
  }
  const url = `${site}/boletim/confirmar?token=${token}`;
  await sendMail({
    to: email,
    subject: "Confirme sua inscrição no boletim PPGADM em Agenda",
    text: `Recebemos um pedido de inscrição deste e-mail no boletim PPGADM em Agenda (PPGADM UFV Conecta).\n\nPara confirmar, acesse:\n${url}\n\nSe você não fez este pedido, ignore esta mensagem: nenhum boletim será enviado.`,
    html: `<p>Recebemos um pedido de inscrição deste e-mail no boletim <strong>PPGADM em Agenda</strong> (PPGADM UFV Conecta).</p><p><a href="${escapeHtml(url)}">Confirmar inscrição</a></p><p style="color:#666">Se você não fez este pedido, ignore esta mensagem: nenhum boletim será enviado.</p>`,
  });
}

export async function subscribe(_prev: FormState, form: FormData): Promise<FormState> {
  if (form.get("website")) return { ok: true, message: "Verifique sua caixa de entrada para confirmar a inscrição.", errors: {} };
  if (!emailConfigured()) return { ok: false, message: "As inscrições estão temporariamente indisponíveis: o serviço de e-mail do portal ainda não foi configurado.", errors: {} };
  const parsed = SubscribeSchema.safeParse({
    email: form.get("email") ?? "",
    name: (form.get("name") as string) || undefined,
    frequency: form.get("frequency") ?? "semanal",
    consent: form.get("consent") ?? "",
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { ok: false, message: "Revise os campos indicados.", errors };
  }
  // Proteção simples contra abuso em massa.
  const [recent] = await db.select({ n: sql<number>`count(*)::int` }).from(subscribers).where(gt(subscribers.createdAt, new Date(Date.now() - 3600_000)));
  if ((recent?.n ?? 0) > 60) return { ok: false, message: "Muitas inscrições em pouco tempo. Tente novamente mais tarde.", errors: {} };

  const d = parsed.data;
  const interests: SubscriberInterests = { ...readInterests(form), concursos: readConcursoPrefs(form) };
  const [existing] = await db.select().from(subscribers).where(eq(subscribers.email, d.email));
  let token: string;
  let confirmed = false;
  if (existing && existing.confirmedAt && !existing.unsubscribedAt) {
    token = existing.token;
    confirmed = true;
  } else if (existing) {
    token = newToken();
    await db
      .update(subscribers)
      .set({ token, name: d.name ?? existing.name, frequency: d.frequency, interests, consentAt: new Date(), confirmedAt: null, unsubscribedAt: null })
      .where(eq(subscribers.id, existing.id));
  } else {
    token = newToken();
    await db.insert(subscribers).values({ email: d.email, name: d.name ?? null, frequency: d.frequency, interests, token, consentAt: new Date() });
  }
  try {
    await sendConfirmation(d.email, token, confirmed);
  } catch (err) {
    console.error("[boletim] falha no envio da confirmação:", (err as Error).message);
    return { ok: false, message: "Não foi possível enviar o e-mail de confirmação agora. Tente novamente mais tarde.", errors: {} };
  }
  // Mesma resposta para e-mails novos e já inscritos (não revela quem está na lista).
  return { ok: true, message: "Enviamos uma mensagem para o e-mail informado. Abra o link recebido para concluir.", errors: {} };
}

export async function confirmSubscription(_prev: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const [s] = token ? await db.select().from(subscribers).where(eq(subscribers.token, token)) : [];
  if (!s) return { ok: false, message: "Link inválido ou expirado. Faça a inscrição novamente.", errors: {} };
  if (!s.confirmedAt || s.unsubscribedAt) await db.update(subscribers).set({ confirmedAt: new Date(), unsubscribedAt: null }).where(eq(subscribers.id, s.id));
  return { ok: true, message: "Inscrição confirmada. Você receberá o boletim PPGADM em Agenda conforme a frequência escolhida.", errors: {} };
}

export async function unsubscribe(_prev: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const [s] = token ? await db.select().from(subscribers).where(eq(subscribers.token, token)) : [];
  if (!s) return { ok: false, message: "Link inválido. Se precisar de ajuda, fale com a representação discente.", errors: {} };
  await db.update(subscribers).set({ unsubscribedAt: new Date(), token: newToken() }).where(eq(subscribers.id, s.id));
  return { ok: true, message: "Inscrição cancelada. Você não receberá mais o boletim; seu e-mail será apagado em até 30 dias.", errors: {} };
}

export async function updatePreferences(_prev: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const [s] = token ? await db.select().from(subscribers).where(eq(subscribers.token, token)) : [];
  if (!s || s.unsubscribedAt) return { ok: false, message: "Link inválido ou inscrição cancelada.", errors: {} };
  const frequency = form.get("frequency") === "mensal" ? "mensal" : "semanal";
  const name = String(form.get("name") ?? "").trim().slice(0, 120) || null;
  await db.update(subscribers).set({ frequency, name, interests: { ...readInterests(form), lines: s.interests.lines ?? [], concursos: readConcursoPrefs(form, s.interests.concursos) } }).where(eq(subscribers.id, s.id));
  return { ok: true, message: "Preferências atualizadas.", errors: {} };
}
