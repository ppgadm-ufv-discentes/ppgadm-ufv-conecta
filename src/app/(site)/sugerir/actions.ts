"use server";

import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { suggestions } from "@/db/schema";
import { clientIp, hashIp } from "@/lib/auth/session";
import { SUGGESTION_KINDS } from "@/lib/catalog";
import { fromLocalInput } from "@/lib/dates";
import { notifyTeam } from "@/lib/newsletter/email";
import { siteUrl } from "@/lib/site";
import { isHttpUrl } from "@/lib/text";

export type SuggestState = { ok: boolean; message: string; errors: Record<string, string>; values?: Record<string, string> };

const Schema = z.object({
  kind: z.string().refine((k) => k in SUGGESTION_KINDS, "Escolha o tipo de sugestão."),
  title: z.string().trim().min(5, "Informe um título com pelo menos 5 caracteres.").max(300, "Título muito longo (máximo de 300 caracteres)."),
  description: z.string().trim().max(5000, "Descrição muito longa (máximo de 5.000 caracteres).").optional(),
  dateText: z.string().trim().max(200).optional(),
  startsAt: z.string().trim().optional(),
  url: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .refine((u) => !u || isHttpUrl(u), "Informe um endereço completo, começando com http:// ou https://."),
  submitterName: z.string().trim().min(2, "Informe seu nome.").max(200),
  submitterEmail: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(200),
  submitterRole: z.enum(["docente", "discente", "grupo-pesquisa", "secretaria", "outro"]).optional(),
  consent: z.literal("on", { errorMap: () => ({ message: "É preciso concordar com o tratamento dos dados para enviar." }) }),
});

const MAX_PER_HOUR = 5;

export async function submitSuggestion(_prev: SuggestState, form: FormData): Promise<SuggestState> {
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  const values = { ...raw };
  delete values.website;
  // Campo-armadilha: preenchido apenas por robôs. Responde como sucesso, sem gravar.
  if (raw.website) return { ok: true, message: "Sugestão recebida. Obrigado!", errors: {} };

  const parsed = Schema.safeParse({ ...raw, submitterRole: raw.submitterRole || undefined, url: raw.url || undefined });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false, message: "Revise os campos indicados.", errors, values };
  }
  const d = parsed.data;
  const startsAt = d.startsAt ? fromLocalInput(d.startsAt) : null;
  if (d.startsAt && !startsAt) return { ok: false, message: "Revise os campos indicados.", errors: { startsAt: "Data e horário inválidos." }, values };

  const ipH = hashIp(await clientIp());
  if (ipH) {
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(suggestions)
      .where(and(eq(suggestions.ipHash, ipH), gt(suggestions.createdAt, new Date(Date.now() - 3600_000))));
    if ((r?.n ?? 0) >= MAX_PER_HOUR) return { ok: false, message: "Muitos envios em pouco tempo. Tente novamente em uma hora.", errors: {}, values };
  }

  const [row] = await db
    .insert(suggestions)
    .values({
      kind: d.kind,
      title: d.title,
      description: d.description || null,
      dateText: d.dateText || null,
      startsAt,
      url: d.url || null,
      submitterName: d.submitterName,
      submitterEmail: d.submitterEmail,
      submitterRole: d.submitterRole ?? null,
      consent: true,
      ipHash: ipH,
    })
    .returning({ id: suggestions.id });

  await notifyTeam(
    `Nova sugestão: ${SUGGESTION_KINDS[d.kind]}`,
    `${d.title}\n\nTipo: ${SUGGESTION_KINDS[d.kind]}\nData informada: ${d.dateText || "—"}\nLink: ${d.url || "—"}\n\nAnalise em ${siteUrl()}/admin/sugestoes/${row.id}`,
  ).catch(() => false);

  return { ok: true, message: "Sugestão recebida. A equipe vai conferir as informações antes de publicar; se precisar, entraremos em contato pelo e-mail informado.", errors: {} };
}
