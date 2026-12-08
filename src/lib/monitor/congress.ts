/**
 * Monitoramento de congressos: lê a página oficial e detecta datas rotuladas
 * (submissão, resultado, inscrição, realização). As datas detectadas NÃO substituem as
 * confirmadas automaticamente: ficam registradas para aprovação no painel, com o trecho de origem.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { congresses, history } from "@/db/schema";
import { todayIso } from "@/lib/dates";
import { foldSameLength, findDateSpans } from "./dates-extract";
import { parseHtml } from "./extract";

export type CongressField = "submissionDeadline" | "resultsDate" | "registrationDeadline" | "startDate" | "endDate";

const LABELS: Record<Exclude<CongressField, "endDate">, RegExp> = {
  submissionDeadline:
    /(submiss|envio de trabalhos|envio dos trabalhos|envio de artigos|chamada de trabalhos|call for (papers|abstracts|proposals|panels|submissions|sessions)|paper submission|deadline for (submissions|papers|abstracts)|recepcion de (trabajos|ponencias)|presentacion de ponencias|propostas de trabalho)/g,
  resultsDate: /(resultado|aprovados|notificacao|notification|acceptance|aceite|decision|comunicacion de aceptacion|evaluat|avaliacao dos trabalhos|evaluacion)/g,
  registrationDeadline: /(inscric|registration|early.?bird|inscripcion|pagamento)/g,
  startDate:
    /(realizacao|sera realizad|acontecera|will (be held|take place)|takes place|conference dates?|event dates?|data do evento|datas do evento|fechas del congreso|se realizara|celebrara|annual meeting|conference|congress|congresso|encontro|colloquium|coloquio|simposio|seminario)/g,
};

export type DetectedDates = Partial<Record<CongressField, { date: string; snippet: string }>>;

/** Marcas que indicam data de versão, atualização ou publicação do próprio documento. */
const VERSION_MARK = /(\bv\.|\bversao\b|\bversion\b|\bver\.|atualizad[oa] em|updated on|last updated|publicad[oa] em|published on|posted on|revisad[oa] em)\s*:?\s*(de\s+)?$/;

/**
 * Atribui a cada data (ou período) o rótulo MAIS PRÓXIMO que a antecede, considerando apenas o texto
 * desde a data anterior. Rótulos seguidos de um ano (data não reconhecida, como "Late March 2027")
 * são ignorados. As datas detectadas sempre passam por revisão humana antes de irem ao calendário.
 */
export function detectCongressDates(text: string): DetectedDates {
  const folded = foldSameLength(text);
  const spans = findDateSpans(text);
  const out: DetectedDates = {};
  const snippet = (i: number, len: number) => text.slice(Math.max(0, i - 80), Math.min(text.length, i + len + 30)).replace(/\s+/g, " ").trim();

  let prevEnd = 0;
  for (const span of spans) {
    // Data da versão/atualização do documento ("Chamada de Trabalhos - V. 27/11/2026"), não um prazo do evento
    if (VERSION_MARK.test(folded.slice(Math.max(0, span.index - 30), span.index))) {
      prevEnd = span.index + span.length;
      continue;
    }
    const segStart = Math.max(prevEnd, span.index - 140);
    const seg = folded.slice(segStart, span.index);
    prevEnd = span.index + span.length;
    let best: { field: Exclude<CongressField, "endDate">; pos: number } | null = null;
    for (const [field, re] of Object.entries(LABELS) as [Exclude<CongressField, "endDate">, RegExp][]) {
      for (const m of seg.matchAll(re)) {
        const after = seg.slice(m.index! + m[0].length);
        if (/\b20\d{2}\b/.test(after)) continue;
        if (!best || m.index! > best.pos) best = { field, pos: m.index! };
      }
    }
    if (!best) continue;
    const snip = snippet(span.index, span.length);
    if (best.field === "startDate") {
      if (!out.startDate) {
        out.startDate = { date: span.start, snippet: snip };
        if (span.end) out.endDate = { date: span.end, snippet: snip };
      }
    } else {
      // Em períodos ("de X a Y"), prazos e resultados valem pela data final; havendo mais de uma, a mais recente.
      const target = span.end ?? span.start;
      const prev = out[best.field];
      if (!prev || target > prev.date) out[best.field] = { date: target, snippet: snip };
    }
  }
  return out;
}

const FIELD_LABEL: Record<CongressField, string> = {
  submissionDeadline: "Prazo de submissão",
  resultsDate: "Divulgação dos resultados",
  registrationDeadline: "Prazo de inscrição",
  startDate: "Início do evento",
  endDate: "Término do evento",
};
export { FIELD_LABEL as CONGRESS_FIELD_LABEL };

/** Registra datas detectadas; se divergem das confirmadas, encaminha para revisão. */
export async function processCongressPage(congressId: number, html: string, url: string, runId: number | null) {
  const [c] = await db.select().from(congresses).where(eq(congresses.id, congressId));
  if (!c) return { changed: false, detected: {} as DetectedDates };
  const page = parseHtml(html, url);
  const detected = detectCongressDates(page.mainText || page.text);
  const fields = Object.keys(detected) as CongressField[];
  const differences = fields.filter((f) => c[f] !== detected[f]!.date);
  const prevDetected = JSON.stringify(c.detected ?? {});
  const changed = JSON.stringify(detected) !== prevDetected;

  const patch: Partial<typeof congresses.$inferInsert> = { lastVerifiedAt: new Date(), updatedAt: new Date() };
  if (changed) {
    patch.detected = detected as Record<string, { date: string; snippet: string }>;
    patch.detectedAt = new Date();
  }
  if (differences.length && changed) {
    if (c.status === "confirmado" || c.status === "aguardando_divulgacao") patch.status = "pendente_revisao";
    patch.verificationNotes = `Datas detectadas na página oficial diferem das cadastradas: ${differences.map((f) => FIELD_LABEL[f]).join(", ")}. Revise no painel.`;
    await db.insert(history).values({
      entity: "congress",
      entityId: c.id,
      changeType: "datas_detectadas",
      oldValue: Object.fromEntries(differences.map((f) => [f, c[f]])),
      newValue: Object.fromEntries(differences.map((f) => [f, detected[f]!.date])),
      runId,
    });
  }
  // Evento encerrado
  const end = c.endDate ?? c.startDate;
  if (end && end < todayIso() && c.status !== "encerrado") patch.status = "encerrado";
  await db.update(congresses).set(patch).where(eq(congresses.id, c.id));
  return { changed: differences.length > 0 && changed, detected };
}
