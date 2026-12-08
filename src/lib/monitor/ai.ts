/**
 * Apoio opcional de IA (Claude, Anthropic) para extração e resumo em português.
 *
 * Princípios:
 * - A IA NUNCA é fonte única de dado factual. Toda data proposta pela IA precisa vir acompanhada
 *   de uma citação literal da página oficial, e a data precisa ser reencontrada nessa citação pelo
 *   extrator determinístico. Caso contrário, é descartada e a chamada vai para revisão humana.
 * - Resumos e temas gerados são marcados como "gerado por IA a partir do texto oficial".
 * - Sem ANTHROPIC_API_KEY configurada, o módulo fica desativado e o sistema funciona só com heurísticas.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { collapseWhitespace } from "@/lib/text";
import { textContainsDate } from "./dates-extract";

export function aiEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY && process.env.MONITOR_AI !== "off";
}

export function aiModel(): string {
  return process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
}

const ExtractionSchema = z.object({
  is_call_for_papers: z.boolean().describe("A página anuncia uma chamada aberta para submissão de artigos, capítulos ou dossiê?"),
  call_type: z.enum(["dossie", "edicao_especial", "special_issue", "call_for_papers", "fluxo_continuo", "capitulo_livro", "coletanea", "outro"]),
  deadline_iso: z.string().nullable().describe("Prazo final de submissão de textos completos, AAAA-MM-DD, ou null se não houver"),
  deadline_quote: z.string().nullable().describe("Trecho LITERAL da página que contém o prazo (copiado exatamente)"),
  opening_iso: z.string().nullable(),
  opening_quote: z.string().nullable(),
  accepted_languages: z.array(z.enum(["pt", "en", "es", "fr", "it", "de"])).describe("Idiomas aceitos explicitamente mencionados; vazio se não mencionado"),
  themes: z.array(z.string()).describe("Até 8 eixos temáticos explicitamente listados na chamada, em português"),
  summary_pt: z.string().describe("Resumo fiel da proposta em português, 2 a 4 frases, sem acrescentar fatos"),
});

export type AiExtraction = {
  model: string;
  isCall: boolean;
  callType: string;
  deadline: string | null;
  deadlineQuote: string | null;
  opening: string | null;
  openingQuote: string | null;
  languages: string[];
  themes: string[];
  summaryPt: string | null;
  /** Campos descartados por não serem confirmados no texto oficial. */
  rejected: string[];
};

const SYSTEM = `Você auxilia o portal acadêmico PPGADM UFV Conecta a ler páginas oficiais de periódicos científicos.
Extraia apenas o que está escrito na página. Não invente, não estime e não complete informações ausentes.
Se o prazo não estiver explícito com dia, mês e ano, use null. Citações devem ser cópias literais do texto fornecido.
O resumo deve ser em português do Brasil, fiel ao texto, sem opiniões e sem informações externas.`;

function normalizeForQuote(s: string) {
  return collapseWhitespace(s.normalize("NFC")).toLowerCase();
}

/** Valida as respostas da IA contra o texto oficial. Exportada para testes. */
export function validateAiAgainstText(
  pageText: string,
  raw: { deadline_iso: string | null; deadline_quote: string | null; opening_iso: string | null; opening_quote: string | null },
) {
  const haystack = normalizeForQuote(pageText);
  const rejected: string[] = [];
  const check = (iso: string | null, quote: string | null, field: string) => {
    if (!iso) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      rejected.push(`${field}: formato inválido`);
      return null;
    }
    if (!quote || !haystack.includes(normalizeForQuote(quote))) {
      rejected.push(`${field}: citação não encontrada literalmente na página`);
      return null;
    }
    if (!textContainsDate(quote, iso)) {
      rejected.push(`${field}: a data ${iso} não aparece na citação`);
      return null;
    }
    return iso;
  };
  const deadline = check(raw.deadline_iso, raw.deadline_quote, "prazo");
  const opening = check(raw.opening_iso, raw.opening_quote, "abertura");
  return { deadline, opening, rejected };
}

export async function aiExtractCall(input: { url: string; title: string; text: string }): Promise<AiExtraction> {
  const client = new Anthropic();
  const model = aiModel();
  // Páginas muito longas: o conteúdo relevante de chamadas fica no início; limite generoso para custo previsível.
  const MAX_CHARS = 120_000;
  const text = input.text.length > MAX_CHARS ? input.text.slice(0, MAX_CHARS) : input.text;
  const response = await client.beta.messages.parse({
    model,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(ExtractionSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: `URL oficial: ${input.url}\nTítulo: ${input.title}\n\nTexto da página:\n"""\n${text}\n"""`,
      },
    ],
  });
  if (response.stop_reason === "refusal") throw new Error("A IA recusou o processamento desta página");
  const out = response.parsed_output;
  if (!out) throw new Error("Resposta da IA sem conteúdo estruturado válido");
  const v = validateAiAgainstText(input.text, out);
  return {
    model: response.model ?? model,
    isCall: out.is_call_for_papers,
    callType: out.call_type,
    deadline: v.deadline,
    deadlineQuote: v.deadline ? out.deadline_quote : null,
    opening: v.opening,
    openingQuote: v.opening ? out.opening_quote : null,
    languages: out.accepted_languages,
    themes: out.themes.slice(0, 8),
    summaryPt: out.summary_pt?.trim() || null,
    rejected: v.rejected,
  };
}
