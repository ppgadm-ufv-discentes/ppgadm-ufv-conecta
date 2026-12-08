import { asc } from "drizzle-orm";
import { db } from "@/db";
import { calls, journals } from "@/db/schema";
import { APC_STATUS, CALL_TYPES, THEMATIC_AREAS } from "@/lib/catalog";
import { isIsoDate } from "@/lib/dates";
import { isHttpUrl, parseTags } from "@/lib/text";

const AREAS = new Set(THEMATIC_AREAS.map((a) => a.slug));

/** Lê e valida o formulário de chamada do painel. */
export function readCallForm(form: FormData) {
  const errors: Record<string, string> = {};
  // Navegadores enviam quebras de linha de <textarea> como CRLF; normaliza para comparar com o salvo
  const s = (k: string) => String(form.get(k) ?? "").replace(/\r\n?/g, "\n").trim();
  const title = s("titleOriginal");
  if (title.length < 5) errors.titleOriginal = "Informe o título original da chamada.";
  const callUrl = s("callUrl");
  if (!isHttpUrl(callUrl)) errors.callUrl = "Informe o link oficial da chamada (http/https).";
  const submissionUrl = s("submissionUrl");
  if (submissionUrl && !isHttpUrl(submissionUrl)) errors.submissionUrl = "Link inválido.";
  const deadline = s("deadline");
  if (deadline && !isIsoDate(deadline)) errors.deadline = "Data inválida.";
  const openingDate = s("openingDate");
  if (openingDate && !isIsoDate(openingDate)) errors.openingDate = "Data inválida.";
  const year = s("publicationYear");
  if (year && !/^20\d{2}$/.test(year)) errors.publicationYear = "Ano inválido.";
  const callType = s("callType");
  if (!(callType in CALL_TYPES)) errors.callType = "Escolha o tipo.";
  const apcStatus = s("apcStatus") || "nao_informado";
  if (!(apcStatus in APC_STATUS)) errors.apcStatus = "Opção inválida.";
  const journalId = s("journalId");
  const values = {
    titleOriginal: title.slice(0, 500),
    summaryPt: s("summaryPt") || null,
    callType,
    scope: s("scope") === "nacional" || s("scope") === "internacional" ? s("scope") : null,
    languages: parseTags(s("languages")).map((l) => l.toLowerCase().slice(0, 5)),
    openingDate: openingDate || null,
    deadline: deadline || null,
    publicationYear: year ? Number(year) : null,
    callUrl,
    submissionUrl: submissionUrl || null,
    apcStatus,
    apcDetails: s("apcDetails") || null,
    themes: parseTags(s("themes")).slice(0, 20),
    areas: form.getAll("areas").map(String).filter((a) => AREAS.has(a)),
    journalId: journalId ? Number(journalId) : null,
  };
  return { values, errors };
}

export type CallFormValues = ReturnType<typeof readCallForm>["values"];

/** Monta os dados que o formulário enviaria para os valores informados (usado para comparar com o salvo). */
export function callFormDataFrom(values: ReturnType<typeof callToFormValues>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) {
    if (Array.isArray(v)) for (const item of v) fd.append(k, String(item));
    else fd.set(k, String(v ?? ""));
  }
  return fd;
}

/**
 * Valores salvos de uma chamada vistos "através do formulário": o mesmo caminho que um envio sem alterações
 * percorreria. Temas extraídos automaticamente podem conter vírgulas, que o campo de texto separa em itens;
 * comparar com esta versão evita contar como alteração (e travar) campos em que ninguém mexeu.
 */
export function callBaselineValues(c: Partial<typeof calls.$inferSelect>): CallFormValues {
  return readCallForm(callFormDataFrom(callToFormValues(c))).values;
}

export async function callFormOptions() {
  const js = await db.select({ id: journals.id, title: journals.title }).from(journals).orderBy(asc(journals.titleNormalized));
  return {
    journals: Object.fromEntries(js.map((j) => [String(j.id), j.title])),
    callTypes: CALL_TYPES,
    apc: APC_STATUS,
    areas: THEMATIC_AREAS.map((a) => ({ slug: a.slug, name: a.name })),
  };
}

export function callToFormValues(c: Partial<typeof calls.$inferSelect>) {
  return {
    titleOriginal: c.titleOriginal ?? "",
    summaryPt: c.summaryPt ?? "",
    callType: c.callType ?? "call_for_papers",
    scope: c.scope ?? "",
    languages: (c.languages ?? []).join(", "),
    openingDate: c.openingDate ?? "",
    deadline: c.deadline ?? "",
    publicationYear: c.publicationYear ? String(c.publicationYear) : "",
    callUrl: c.callUrl ?? "",
    submissionUrl: c.submissionUrl ?? "",
    apcStatus: c.apcStatus ?? "nao_informado",
    apcDetails: c.apcDetails ?? "",
    themes: (c.themes ?? []).join(", "),
    areas: c.areas ?? [],
    journalId: c.journalId ? String(c.journalId) : "",
  };
}
