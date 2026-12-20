import { formatDateIso, formatDateTime } from "@/lib/dates";

/** Rótulos legíveis para os campos registrados no histórico. */
const FIELD_LABELS: Record<string, string> = {
  status: "Situação",
  deadline: "Prazo",
  deadlineSnippet: "Trecho do prazo",
  snippet: "Trecho do prazo",
  openingDate: "Abertura",
  title: "Título",
  titleOriginal: "Título original",
  summaryPt: "Resumo",
  officialUrl: "Link oficial",
  submissionUrl: "Link de submissão",
  callType: "Tipo de chamada",
  journalId: "Periódico",
  apcStatus: "Taxa de publicação",
  apcDetails: "Detalhes da taxa",
  languages: "Idiomas",
  scope: "Abrangência",
  themes: "Temas",
  areas: "Áreas temáticas",
  expectedYear: "Ano de publicação previsto",
  submissionDeadline: "Prazo de submissão",
  registrationDeadline: "Prazo de inscrição",
  resultsDate: "Divulgação de resultados",
  startDate: "Início do evento",
  endDate: "Término do evento",
  registrationStart: "Início das inscrições",
  registrationEnd: "Fim das inscrições",
  registrationEndTime: "Horário-limite",
  exemptionEnd: "Isenção até",
  examDate: "Provas",
  stage: "Etapa",
  positions: "Cargos",
  vacancies: "Vagas imediatas",
  featured: "Destaque",
  extended: "Prorrogado",
  editalUrl: "Edital",
  registrationUrl: "Página de inscrição",
  rectifications: "Retificações",
  feeText: "Taxa de inscrição",
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "não informado";
  if (typeof v === "string") {
    if (ISO_DATE.test(v)) return formatDateIso(v);
    if (ISO_DATETIME.test(v)) {
      const d = new Date(v);
      if (!Number.isNaN(d.getTime())) return formatDateTime(d);
    }
    const s = /^[a-z_]+$/.test(v) ? v.replace(/_/g, " ") : v;
    return s.length > 140 ? `${s.slice(0, 140)}…` : s;
  }
  if (typeof v === "number" || typeof v === "boolean") return v === true ? "sim" : v === false ? "não" : String(v);
  if (Array.isArray(v)) return v.length ? v.map(formatValue).join(", ") : "não informado";
  const json = JSON.stringify(v);
  return json.length > 140 ? `${json.slice(0, 140)}…` : json;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Converte os valores antigo/novo de um registro do histórico em linhas legíveis,
 * por exemplo "Prazo: 30/04/2027 → 15/05/2027". Aceita valores simples
 * (ex.: situação) ou objetos com os campos alterados.
 */
export function describeHistoryChange(oldValue: unknown, newValue: unknown): string[] {
  if (newValue === null || newValue === undefined) return [];
  if (isRecord(newValue)) {
    const old = isRecord(oldValue) ? oldValue : null;
    const keys = [...new Set([...Object.keys(newValue), ...(old ? Object.keys(old) : [])])];
    return keys.map((k) => {
      const label = FIELD_LABELS[k] ?? k;
      return old ? `${label}: ${formatValue(old[k])} → ${formatValue(newValue[k])}` : `${label}: ${formatValue(newValue[k])}`;
    });
  }
  if (oldValue !== null && oldValue !== undefined) return [`${formatValue(oldValue)} → ${formatValue(newValue)}`];
  return [formatValue(newValue)];
}
