"use server";

import { eq, ilike, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, defenses, events, news, opportunities } from "@/db/schema";
import { canCreate } from "@/lib/admin/access";
import { getResource } from "@/lib/admin/resources";
import { requirePermission } from "@/lib/auth/session";
import { DEFENSE_KINDS, MODALITIES, TRAINING_TYPES } from "@/lib/catalog";
import { addDaysIso, isIsoDate, todayIso } from "@/lib/dates";
import { analyzeCaption, parseInstagramUrl, prefillOptions, type CaptionAnalysis, type PostKind, type PrefillOption } from "@/lib/instagram/caption";

export type ImportRow = { label: string; value: string; hint?: string };
export type ImportState = {
  error?: string;
  values?: { url: string; caption: string; postedAt: string };
  result?: { permalink: string; kindLabel: string; rows: ImportRow[]; warnings: string[]; options: PrefillOption[]; duplicates: { label: string; href: string }[] };
};

const RESOURCE_OF: Record<PostKind, string> = { evento: "eventos", defesa: "defesas", noticia: "noticias", oportunidade: "oportunidades" };
const KIND_LABEL: Record<PostKind, string> = { evento: "Atividade no calendário", defesa: "Defesa ou qualificação", noticia: "Notícia", oportunidade: "Edital ou oportunidade" };

const br = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const hm = (iso: string) => iso.slice(11, 16).replace(":", "h");

function dateRows(a: CaptionAnalysis): ImportRow[] {
  const rows: ImportRow[] = [];
  if (a.date && a.startsAt) {
    const lastDay = a.endsAt ? (a.allDay ? addDaysIso(a.endsAt.slice(0, 10), -1) : a.endsAt.slice(0, 10)) : a.startsAt.slice(0, 10);
    const day = lastDay !== a.startsAt.slice(0, 10) ? `${br(a.startsAt)} a ${br(lastDay)}` : br(a.startsAt);
    rows.push({ label: "Data", value: day, hint: `Trecho da legenda: “${a.date.raw}”${a.date.inferredYear ? " (ano deduzido)" : ""}` });
    rows.push(
      a.allDay
        ? { label: "Horário", value: "Não encontrado: marcado como dia inteiro" }
        : { label: "Horário", value: a.endsAt ? `${hm(a.startsAt)} às ${hm(a.endsAt)}` : hm(a.startsAt), hint: a.time ? `Trecho: “${a.time.raw}”` : undefined },
    );
  } else rows.push({ label: "Data", value: "Não encontrada" });
  if (a.deadline) rows.push({ label: "Prazo citado", value: br(a.deadline.end ?? a.deadline.start), hint: `Trecho: “${a.deadline.raw}”` });
  return rows;
}

/** Lê a legenda colada e devolve o que foi encontrado e os formulários pré-preenchidos. Nada é gravado. */
export async function analyzeInstagramPost(_prev: ImportState, form: FormData): Promise<ImportState> {
  const user = await requirePermission("content.draft");
  const values = {
    url: String(form.get("url") ?? "").trim().slice(0, 500),
    caption: String(form.get("caption") ?? "").slice(0, 5000),
    postedAt: String(form.get("postedAt") ?? "").trim(),
  };
  const post = parseInstagramUrl(values.url);
  if (!post) return { error: "Cole o link de um post do Instagram, por exemplo https://www.instagram.com/p/…/", values };
  if (values.caption.trim().length < 10) return { error: "Cole a legenda do post (o texto que acompanha a imagem).", values };

  const ref = isIsoDate(values.postedAt) ? values.postedAt : todayIso();
  const a = analyzeCaption(values.caption, ref);
  const options = prefillOptions(a, post).filter((o) => {
    const def = getResource(RESOURCE_OF[o.kind]);
    return !!def && canCreate(user, def);
  });

  // Post já usado em algum registro? (procura o código do post nos links e textos)
  const like = `%${post.shortcode}%`;
  const [ev, df, nw, op] = await Promise.all([
    db.select({ id: events.id, title: events.title }).from(events).where(sql`${events.links}::text ilike ${like} or ${events.description} ilike ${like}`).limit(5),
    db.select({ id: defenses.id, title: defenses.title }).from(defenses).where(ilike(defenses.invitationUrl, like)).limit(5),
    db.select({ id: news.id, title: news.title }).from(news).where(ilike(news.body, like)).limit(5),
    db.select({ id: opportunities.id, title: opportunities.title }).from(opportunities).where(ilike(opportunities.description, like)).limit(5),
  ]);
  const duplicates = [
    ...ev.map((r) => ({ label: `Atividade: ${r.title}`, href: `/admin/eventos/${r.id}` })),
    ...df.map((r) => ({ label: `Banca: ${r.title}`, href: `/admin/defesas/${r.id}` })),
    ...nw.map((r) => ({ label: `Notícia: ${r.title}`, href: `/admin/noticias/${r.id}` })),
    ...op.map((r) => ({ label: `Oportunidade: ${r.title}`, href: `/admin/oportunidades/${r.id}` })),
  ];

  const rows: ImportRow[] = [
    { label: "Tipo sugerido", value: KIND_LABEL[a.kind], hint: `Porque ${a.kindReason}.` },
    { label: "Título", value: a.title || "Não encontrado" },
  ];
  if (a.kind === "defesa") {
    rows.push(
      { label: "Banca", value: a.defenseKind ? DEFENSE_KINDS[a.defenseKind].label : "Não identificada" },
      { label: "Discente", value: a.studentName ?? "Não encontrado" },
      { label: "Orientação", value: a.advisor ?? "Não encontrada" },
      { label: "Título do trabalho", value: a.workTitle ?? "Não encontrado" },
    );
  }
  rows.push(...dateRows(a));
  rows.push({ label: "Modalidade", value: a.modality ? MODALITIES[a.modality] : "Não identificada" });
  if (a.location) rows.push({ label: "Local", value: a.location });
  if (a.onlineUrl) rows.push({ label: "Transmissão ou sala virtual", value: a.onlineUrl });
  if (a.registrationUrl) rows.push({ label: "Inscrição", value: a.registrationUrl });
  if (a.otherUrls.length) rows.push({ label: "Outros links", value: a.otherUrls.join("\n") });
  if (a.person) rows.push({ label: a.person.label, value: a.person.value });
  if (a.kind === "evento") {
    const [cat] = await db.select({ name: categories.name }).from(categories).where(eq(categories.slug, a.categorySlug));
    rows.push({ label: "Categoria do calendário", value: cat?.name ?? a.categorySlug });
    if (a.trainingType) rows.push({ label: "Formação discente", value: TRAINING_TYPES[a.trainingType] ?? a.trainingType });
  }

  return { values, result: { permalink: post.permalink, kindLabel: KIND_LABEL[a.kind], rows, warnings: a.warnings, options, duplicates } };
}
