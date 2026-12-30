/**
 * Localiza datas em textos em português, inglês e espanhol e identifica prazos de submissão
 * a partir do contexto (rótulos como "prazo", "deadline", "fecha límite").
 * Apenas datas com ano explícito são consideradas — nada é inferido.
 */
/** Remove acentos e passa para minúsculas preservando o comprimento (índices batem com o original). */
export function foldSameLength(input: string): string {
  let out = "";
  for (const ch of input) {
    const f = ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    out += f.length === ch.length ? f : ch.length === 1 ? (f[0] ?? " ") : ch;
  }
  return out;
}
const fold = foldSameLength;

const MONTHS: Record<string, number> = {
  // português
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12,
  // inglês
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  feb: 2, apr: 4, aug: 8, sep: 9, sept: 9, oct: 10, dec: 12,
  // espanhol
  enero: 1, febrero: 2, mayo: 5, junio: 6, julio: 7, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  ene: 1, dic: 12,
};

export type FoundDate = {
  iso: string;
  index: number;
  length: number;
  raw: string;
};

export function valid(y: number, m: number, d: number): string | null {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export const MONTH_RE = "(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|mayo|junio|julio|septiembre|setiembre|octubre|noviembre|diciembre|jan|fev|feb|mar|abr|apr|mai|jun|jul|ago|aug|set|sep|sept|out|oct|nov|dez|dec|ene|dic)\\.?";

/**
 * Encontra datas no texto. O texto é "dobrado" (sem acentos, minúsculo) mantendo o mesmo
 * comprimento, para que os índices correspondam ao original.
 */
export function findDates(text: string, opts: { preferMonthFirst?: boolean } = {}): FoundDate[] {
  const t = fold(text);
  const out: FoundDate[] = [];
  const push = (iso: string | null, index: number, length: number) => {
    if (!iso) return;
    if (out.some((o) => index < o.index + o.length && o.index < index + length)) return; // sobreposição
    out.push({ iso, index, length, raw: text.slice(index, index + length) });
  };

  // ISO: 2027-03-15
  for (const m of t.matchAll(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g)) push(valid(+m[1], +m[2], +m[3]), m.index!, m[0].length);

  // 15 de março de 2027 | 15 março 2027 | 15th March 2027 | 15 de marzo de 2027 | 1º de abril de 2027
  const dmy = new RegExp(`\\b(\\d{1,2})(?:º|°|o|st|nd|rd|th)?\\s*(?:de\\s+)?${MONTH_RE}\\s*(?:de\\s+|del\\s+|,\\s*)?(20\\d{2})\\b`, "g");
  for (const m of t.matchAll(dmy)) {
    const month = MONTHS[m[2]];
    push(month ? valid(+m[3], month, +m[1]) : null, m.index!, m[0].length);
  }

  // March 15, 2027 | Mar. 15th 2027
  const mdy = new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`, "g");
  for (const m of t.matchAll(mdy)) {
    const month = MONTHS[m[1]];
    push(month ? valid(+m[3], month, +m[2]) : null, m.index!, m[0].length);
  }

  // 15/03/2027 | 15.03.2027 | 15-03-2027 (padrão brasileiro/europeu: dia/mês/ano)
  for (const m of t.matchAll(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](20\d{2})\b/g)) {
    const a = +m[1];
    const b = +m[2];
    let iso: string | null;
    if (b > 12) iso = valid(+m[3], a, b); // claramente mês/dia
    else if (a > 12) iso = valid(+m[3], b, a);
    else iso = opts.preferMonthFirst ? valid(+m[3], a, b) : valid(+m[3], b, a);
    push(iso, m.index!, m[0].length);
  }

  return out.sort((x, y) => x.index - y.index);
}

const STRONG_DEADLINE = [
  "prazo final", "prazo para submiss", "prazo de submiss", "prazo para envio", "prazo para o envio", "prazo limite", "prazo:", "data limite", "data-limite", "data final",
  "deadline", "closing date", "due date", "submissions close", "submission closes", "submissions due",
  "fecha limite", "fecha de cierre", "plazo", "cierre de la convocatoria",
];
const MEDIUM_DEADLINE = [
  "prazo", "submissoes ate", "submissao ate", "submissoes: ate", "recebimento de artigos", "recebimento de trabalhos", "recebimento de propostas", "recebimento de manuscritos",
  "envio de artigos", "envio dos artigos", "ate o dia", "encerram-se", "encerramento", "until", "no later than", "close on", "closes on",
  "submission period", "periodo de submiss", "hasta el",
];
const WEAK_DEADLINE = [" ate ", " by ", "hasta "];
const EXTENDED = ["prorrog", "extended", "new deadline", "novo prazo", "ampliad", "extendid", "nuevo plazo"];
const OPENING = ["abertura", "a partir de", "inicio das submiss", "inicio do periodo", "opens", "open from", "opening", "starting from", "desde", "inicio de", "abertas de", "de submissao:", "periodo de submissao"];
const NOT_DEADLINE = [
  "publicacao prevista", "previsao de publicacao", "expected publication", "publication date", "publicacion prevista", "publication:", "publicacao:",
  "notificacao", "notification", "resultado", "decision", "decisao", "acceptance", "aceite", "evento", "conference date", "realizacao",
  "publicado em", "published", "posted on", "atualizado em", "updated", "data de publicacao do edital",
];

export type DeadlineAnalysis = {
  deadline: string | null;
  deadlineSnippet: string | null;
  opening: string | null;
  openingSnippet: string | null;
  candidates: { iso: string; score: number; snippet: string; extended: boolean; abstractOnly: boolean }[];
  ambiguous: boolean;
  publicationYear: number | null;
};

function snippetAround(text: string, index: number, length: number, before = 90, after = 40) {
  const s = Math.max(0, index - before);
  const e = Math.min(text.length, index + length + after);
  return (s > 0 ? "…" : "") + text.slice(s, e).replace(/\s+/g, " ").trim() + (e < text.length ? "…" : "");
}

/**
 * Analisa o texto de uma chamada e identifica prazo final, abertura e ano de publicação.
 * `registrationPeriod`: em editais, "Inscrições: X a Y" (formato do CNPq) define abertura e prazo. Fica desligado
 * em chamadas de periódicos e congressos, onde "inscrições" costuma ser a inscrição de participantes.
 */
export function analyzeDeadlines(text: string, opts: { preferMonthFirst?: boolean; registrationPeriod?: boolean } = {}): DeadlineAnalysis {
  const folded = fold(text);
  const dates = findDates(text, opts);
  const candidates: DeadlineAnalysis["candidates"] = [];
  let opening: { iso: string; snippet: string } | null = null;

  for (const d of dates) {
    const before = folded.slice(Math.max(0, d.index - 120), d.index);
    const after = folded.slice(d.index + d.length, d.index + d.length + 30);
    const ctx = before + " " + after;
    const nearBefore = folded.slice(Math.max(0, d.index - 50), d.index);
    if (NOT_DEADLINE.some((k) => nearBefore.includes(k))) continue;
    let score = 0;
    if (STRONG_DEADLINE.some((k) => before.includes(k))) score += 3;
    else if (MEDIUM_DEADLINE.some((k) => before.includes(k))) score += 2;
    else if (WEAK_DEADLINE.some((k) => (" " + nearBefore.slice(-25)).includes(k))) score += 1;
    // data imediatamente precedida de "até", "until", "by", "hasta" reforça o rótulo
    if (score > 0 && /\b(ate|until|by|hasta)\b(\s+(o dia|el dia|the))?\s*$/.test(nearBefore)) score += 1;
    const isOpening = OPENING.some((k) => folded.slice(Math.max(0, d.index - 60), d.index).includes(k));
    const extended = EXTENDED.some((k) => ctx.includes(k));
    const abstractOnly = /(resumo|abstract|proposta|proposal|extended abstract|resumen)[^.]{0,40}$/.test(nearBefore) && !/(artigo|manuscri|full paper|texto completo|articulo)/.test(nearBefore);
    if (isOpening && score < 3) {
      if (!opening) opening = { iso: d.iso, snippet: snippetAround(text, d.index, d.length) };
      // período "de 01/02 a 30/04/2027": a segunda data costuma ser o prazo
      continue;
    }
    if (score > 0) candidates.push({ iso: d.iso, score: score + (extended ? 2 : 0), snippet: snippetAround(text, d.index, d.length), extended, abstractOnly });
  }

  // Períodos "de X a Y" / "from X to Y": Y é o prazo quando há rótulo de submissão por perto
  for (let i = 0; i + 1 < dates.length; i++) {
    const a = dates[i];
    const b = dates[i + 1];
    const between = folded.slice(a.index + a.length, b.index);
    if (/^\s*(a|ate|to|until|-|–|—|al|hasta)\s*(o dia\s*)?$/.test(between)) {
      const lead = folded.slice(Math.max(0, a.index - 120), a.index);
      if (opts.registrationPeriod && b.iso >= a.iso && /\binscric(?:ao|oes)(?:\s+(?:abertas|prorrogadas))?\s*:?\s*(?:de\s+|do dia\s+)?$/.test(lead)) {
        const snippet = snippetAround(text, a.index, b.index + b.length - a.index);
        opening = { iso: a.iso, snippet };
        candidates.push({ iso: b.iso, score: 5, snippet, extended: false, abstractOnly: false });
        continue;
      }
      if (/(submiss|envio|recebimento|submission|recepcion|periodo|period)/.test(lead) && !NOT_DEADLINE.some((k) => lead.slice(-50).includes(k))) {
        if (!opening) opening = { iso: a.iso, snippet: snippetAround(text, a.index, a.length) };
        if (!candidates.some((c) => c.iso === b.iso)) candidates.push({ iso: b.iso, score: 3, snippet: snippetAround(text, a.index, b.index + b.length - a.index), extended: false, abstractOnly: false });
      }
    }
  }

  const pubYear = /(?:publica[cç][aã]o|publication|publicaci[oó]n|edi[cç][aã]o|issue|volume|n[uú]mero)[^.]{0,60}?\b(20\d{2})\b/i.exec(text);
  const publicationYear = pubYear ? Number(pubYear[1]) : null;

  if (!candidates.length) {
    return { deadline: null, deadlineSnippet: null, opening: opening?.iso ?? null, openingSnippet: opening?.snippet ?? null, candidates, ambiguous: false, publicationYear };
  }

  const full = candidates.filter((c) => !c.abstractOnly);
  const pool = full.length ? full : candidates;
  const maxScore = Math.max(...pool.map((c) => c.score));
  const top = pool.filter((c) => c.score === maxScore);
  const distinct = [...new Set(top.map((c) => c.iso))];
  // Havendo prorrogação, vale a data mais recente; havendo empate entre datas diferentes, também, mas marcada como ambígua.
  const chosen = top.reduce((acc, c) => (c.iso > acc.iso ? c : acc), top[0]);
  const ambiguous = distinct.length > 1 && !top.some((c) => c.extended);
  return {
    deadline: chosen.iso,
    deadlineSnippet: chosen.snippet,
    opening: opening && opening.iso < chosen.iso ? opening.iso : null,
    openingSnippet: opening && opening.iso < chosen.iso ? opening.snippet : null,
    candidates,
    ambiguous,
    publicationYear,
  };
}

/** Verifica se uma data ISO aparece explicitamente em um trecho de texto (validação de respostas da IA). */
export function textContainsDate(text: string, iso: string): boolean {
  return findDates(text).some((d) => d.iso === iso) || findDates(text, { preferMonthFirst: true }).some((d) => d.iso === iso);
}

/** Expõe meses para testes e para o detector de períodos. */
export const __MONTHS = MONTHS;

export type DateSpan = { start: string; end: string | null; index: number; length: number };

/**
 * Datas e períodos: "13-15 January 2027", "30 July – 3 August 2027", "15 a 18 de setembro de 2027",
 * "August 7-11, 2026", "de 01/02/2027 a 30/04/2027". Só reconhece períodos com ano explícito.
 */
export function findDateSpans(text: string): DateSpan[] {
  const t = fold(text);
  const spans: DateSpan[] = [];
  const ord = "(?:st|nd|rd|th|º|°|o)?";
  const conn = "\\s*(?:-|–|—|to|a|al|e|ate|until)\\s*";
  const M = MONTH_RE;
  const patterns: { re: RegExp; build: (m: RegExpMatchArray) => [string | null, string | null] }[] = [
    // Lista de dias: "11, 12 e 13 de maio de 2027" | "11, 12 and 13 May 2027" (vale do primeiro ao último dia)
    {
      re: new RegExp(`\\b(\\d{1,2})${ord}(?:\\s*,\\s*\\d{1,2}${ord})+\\s*,?\\s*(?:e|and|y|&)\\s*(\\d{1,2})${ord}\\s+(?:de\\s+|of\\s+)?${M}\\s*(?:de\\s+|del\\s+|,\\s*)?(20\\d{2})\\b`, "g"),
      build: (m) => [valid(+m[4], MONTHS[m[3]], +m[1]), valid(+m[4], MONTHS[m[3]], +m[2])],
    },
    // 30 July – 3 August 2027 | 30 de julho a 2 de agosto de 2027 | 30 de julio al 3 de agosto de 2027
    {
      re: new RegExp(`\\b(\\d{1,2})${ord}\\s+(?:de\\s+)?${M}${conn}(\\d{1,2})${ord}\\s+(?:de\\s+)?${M}\\s*(?:de\\s+|del\\s+|,\\s*)?(20\\d{2})\\b`, "g"),
      build: (m) => [valid(+m[5], MONTHS[m[2]], +m[1]), valid(+m[5], MONTHS[m[4]], +m[3])],
    },
    // 13-15 January 2027 | 15 a 18 de setembro de 2027 | 13 al 15 de enero de 2027
    {
      re: new RegExp(`\\b(\\d{1,2})${ord}${conn}(\\d{1,2})${ord}\\s+(?:de\\s+)?${M}\\s*(?:de\\s+|del\\s+|,\\s*)?(20\\d{2})\\b`, "g"),
      build: (m) => [valid(+m[4], MONTHS[m[3]], +m[1]), valid(+m[4], MONTHS[m[3]], +m[2])],
    },
    // July 30 – August 3, 2027
    {
      re: new RegExp(`\\b${M}\\s+(\\d{1,2})${ord}${conn}${M}\\s+(\\d{1,2})${ord},?\\s+(20\\d{2})\\b`, "g"),
      build: (m) => [valid(+m[5], MONTHS[m[1]], +m[2]), valid(+m[5], MONTHS[m[3]], +m[4])],
    },
    // August 7-11, 2026
    {
      re: new RegExp(`\\b${M}\\s+(\\d{1,2})${ord}${conn}(\\d{1,2})${ord},?\\s+(20\\d{2})\\b`, "g"),
      build: (m) => [valid(+m[4], MONTHS[m[1]], +m[2]), valid(+m[4], MONTHS[m[1]], +m[3])],
    },
  ];
  const overlaps = (i: number, l: number) => spans.some((s) => i < s.index + s.length && s.index < i + l);
  for (const p of patterns) {
    for (const m of t.matchAll(p.re)) {
      const [a, b] = p.build(m);
      if (!a || !b || b < a || overlaps(m.index!, m[0].length)) continue;
      spans.push({ start: a, end: b, index: m.index!, length: m[0].length });
    }
  }
  // Datas completas isoladas e pares "X a Y" com as duas datas completas
  const dates = findDates(text).filter((d) => !overlaps(d.index, d.length));
  for (let i = 0; i < dates.length; i++) {
    const d = dates[i];
    const next = dates[i + 1];
    const between = next ? t.slice(d.index + d.length, next.index) : "";
    if (next && /^\s*(a|ate|to|until|-|–|—|al|hasta|e)\s*(o dia\s*)?$/.test(between) && next.iso >= d.iso) {
      spans.push({ start: d.iso, end: next.iso, index: d.index, length: next.index + next.length - d.index });
      i++;
    } else {
      spans.push({ start: d.iso, end: null, index: d.index, length: d.length });
    }
  }
  return spans.sort((x, y) => x.index - y.index);
}
