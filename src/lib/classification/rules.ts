/**
 * Regras de classificação de periódicos/artigos — formato configurável.
 *
 * As regras são armazenadas no banco (tabela `rulesets`) como JSON validado por este esquema.
 * O painel administrativo permite criar uma nova versão quando a CAPES alterar as diretrizes;
 * classificações antigas continuam vinculadas à versão de regras usada no cálculo.
 */
import { z } from "zod";

export const LevelCode = z.enum(["MB", "B", "R", "F"]);
export type LevelCode = z.infer<typeof LevelCode>;

const CategoricalBase = z.object({
  key: z.string().min(2).max(20),
  label: z.string(),
  type: z.literal("categorical"),
  enabled: z.boolean().default(true),
  /** Valor normalizado (maiúsculas, sem espaços) -> nível. Ex.: {"A*": "MB", "A": "MB"} */
  map: z.record(z.string(), LevelCode),
});

const PercentileBand = z.object({
  /** Posição percentual inicial (0 = periódico de maior indicador). */
  fromPct: z.number().min(0).max(100),
  /** Posição percentual final (exclusiva). */
  toPct: z.number().min(0).max(100),
  level: LevelCode.nullable(),
  /** Exige presença na SciELO Brasil para atingir `level`. */
  requiresScielo: z.boolean().optional(),
  /** Nível atribuído quando `requiresScielo` não é atendido. */
  levelWithoutScielo: LevelCode.nullable().optional(),
  label: z.string().optional(),
});

const PercentileBase = z.object({
  key: z.string().min(2).max(20),
  label: z.string(),
  type: z.literal("percentile_bands"),
  enabled: z.boolean().default(true),
  metric: z.string(),
  bands: z.array(PercentileBand).min(1),
});

export const RulesSchema = z.object({
  version: z.number().int().default(1),
  levels: z
    .array(z.object({ code: LevelCode, label: z.string(), points: z.number() }))
    .length(4),
  bases: z.array(z.discriminatedUnion("type", [CategoricalBase, PercentileBase])).min(1),
  scieloAdjustment: z.object({
    enabled: z.boolean(),
    steps: z.number().int().min(0).max(3),
    cap: LevelCode,
    /** spell_only: ajuste aplicado apenas à classificação obtida via SPELL. */
    scope: z.enum(["spell_only", "all_bases"]),
    /** Chave da base cujo resultado é ajustado quando scope = spell_only. */
    spellBaseKey: z.string().default("SPELL"),
  }),
  aggregation: z.literal("best"),
});

export type Rules = z.infer<typeof RulesSchema>;

/** Ordem de qualidade: índice menor = melhor. */
export const LEVEL_ORDER: LevelCode[] = ["MB", "B", "R", "F"];

export function betterLevel(a: LevelCode | null, b: LevelCode | null): LevelCode | null {
  if (!a) return b;
  if (!b) return a;
  return LEVEL_ORDER.indexOf(a) <= LEVEL_ORDER.indexOf(b) ? a : b;
}

export function raiseLevel(level: LevelCode, steps: number, cap: LevelCode): LevelCode {
  const idx = LEVEL_ORDER.indexOf(level);
  const capIdx = LEVEL_ORDER.indexOf(cap);
  if (idx <= capIdx) return level; // já está no teto ou acima dele: não altera
  return LEVEL_ORDER[Math.max(capIdx, idx - steps)];
}

/**
 * Regras oficiais da Área 27 para o quadriênio 2025–2028.
 * Fonte: Ficha de Avaliação da Área 27 (CAPES, disponibilizada em 23/05/2025), item 2.1, Quadro 1 (p. 13–14),
 * e Documento de Área (05/05/2025), seção 2.2, Quadro 5 (p. 30–31).
 *
 * Quadro 1 – Avaliação dos artigos da Área 27
 *   Classificação | ABDC    | ABS  | JCR | SJR | SPELL
 *   MB            | A e A*  | >= 2 | Q1  | Q1  | —
 *   B             | B       | 1    | Q2  | Q2  | 10% superiores
 *   R             | C       | —    | Q3  | Q3  | 30% seguintes
 *   F             | —       | —    | Q4  | Q4  | 30% seguintes
 */
export const AREA27_2025_2028_RULES: Rules = {
  version: 1,
  levels: [
    { code: "MB", label: "Muito Bom", points: 8 },
    { code: "B", label: "Bom", points: 4 },
    { code: "R", label: "Regular", points: 2 },
    { code: "F", label: "Fraco", points: 1 },
  ],
  bases: [
    { key: "ABDC", label: "ABDC Journal Quality List", type: "categorical", enabled: true, map: { "A*": "MB", A: "MB", B: "B", C: "R" } },
    { key: "AJG", label: "Academic Journal Guide (ABS)", type: "categorical", enabled: true, map: { "4*": "MB", "4": "MB", "3": "MB", "2": "MB", "1": "B" } },
    { key: "JCR", label: "JCR (Clarivate) — quartil", type: "categorical", enabled: true, map: { Q1: "MB", Q2: "B", Q3: "R", Q4: "F" } },
    { key: "SJR", label: "SJR (Scopus/SCImago) — quartil", type: "categorical", enabled: true, map: { Q1: "MB", Q2: "B", Q3: "R", Q4: "F" } },
    {
      key: "SPELL",
      label: "SPELL — fator de impacto de 5 anos sem autocitação",
      type: "percentile_bands",
      enabled: true,
      metric: "Fator de impacto de cinco anos sem autocitação (SPELL)",
      bands: [
        { fromPct: 0, toPct: 10, level: "B", requiresScielo: true, levelWithoutScielo: "R", label: "10% superiores" },
        { fromPct: 10, toPct: 40, level: "R", label: "30% seguintes" },
        { fromPct: 40, toPct: 70, level: "F", label: "30% seguintes" },
        { fromPct: 70, toPct: 100, level: null, label: "30% restantes (sem classificação pelo SPELL)" },
      ],
    },
  ],
  scieloAdjustment: { enabled: true, steps: 1, cap: "B", scope: "spell_only", spellBaseKey: "SPELL" },
  aggregation: "best",
};

export const AREA27_RULESET_META = {
  name: "Área 27 — Quadro 1 (Ficha de Avaliação 2025–2028)",
  cycle: "Quadriênio 2025–2028 (Avaliação Quadrienal 2029)",
  area: "Administração Pública e de Empresas, Ciências Contábeis e Turismo (Área 27)",
  documentTitle: "Ficha de Avaliação — Área 27 — Quadriênio 2025–2028 (CAPES/DAV)",
  documentUrl:
    "https://www.gov.br/capes/pt-br/acesso-a-informacao/acoes-e-programas/avaliacao/sobre-a-avaliacao/areas-avaliacao/sobre-as-areas-de-avaliacao/colegio-de-humanidades/ciencias-sociais-aplicadas/administracao-publica-e-de-empresas-ciencias-contabeis-e-turismo/adm-ficha.pdf/@@display-file/file",
  documentDate: "2025-05-23",
  pageRef:
    "Ficha de Avaliação, item 2.1, observações 5 a 7 e Quadro 1 (p. 13–14); Documento de Área (disponibilizado em 05/05/2025), seção 2.2, Quadro 5 (p. 30–31).",
  interpretationNotes: [
    "1. A classificação considera a melhor posição do periódico entre as listas/bases (ABDC, ABS/AJG, JCR, SJR e SPELL), conforme o texto oficial.",
    "2. SPELL: o Documento de Área especifica o fator de impacto de cinco anos sem autocitação. As faixas são calculadas pela posição do periódico entre todos os periódicos com esse indicador na lista importada.",
    "3. Leitura adotada (o texto oficial não detalha casos-limite): periódico no décil superior do SPELL sem presença na SciELO Brasil recebe R; os 30% restantes não recebem classificação pelo SPELL.",
    "4. Leitura adotada: o ajuste SciELO Brasil (um nível acima, limitado a B) é aplicado à classificação obtida pelo SPELL, pois o item 6 da Ficha trata 'dos artigos classificados por meio do Spell'. A opção 'all_bases' pode ser ativada pelo painel caso a coordenação da área esclareça de outro modo.",
    "5. A Ficha não fixa o ano de referência das listas. O portal usa a lista mais recente importada de cada base e exibe o ano de referência utilizado.",
    "6. A partir do ciclo 2025–2028, a Área avalia artigos (e não periódicos). A classificação exibida é uma ESTIMATIVA para o periódico, com base nas listas importadas, e não substitui a avaliação oficial da CAPES.",
    "7. Não há equivalência entre os estratos do antigo Qualis (A1–C) e os níveis MB/B/R/F. Classificações Qualis de ciclos anteriores são exibidas separadamente, quando importadas.",
  ].join("\n"),
};

export function parseRules(json: unknown): Rules {
  return RulesSchema.parse(json);
}

export function pointsFor(rules: Rules, level: LevelCode | null): number | null {
  if (!level) return null;
  return rules.levels.find((l) => l.code === level)?.points ?? null;
}
