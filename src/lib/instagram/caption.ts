/**
 * Leitura assistida de posts do Instagram do programa.
 *
 * O portal NÃO acessa o Instagram: a equipe cola o link e a legenda do post no painel, e este módulo
 * só lê o texto colado para sugerir título, tipo, data, horário, local, modalidade e links.
 * O resultado serve para pré-preencher um formulário do painel; nada é gravado ou publicado aqui.
 * Quando a legenda não traz o ano, ele é deduzido da data do post e isso é sinalizado como aviso.
 */
import { addDaysIso } from "@/lib/dates";
import { __MONTHS as MONTHS, findDateSpans, foldSameLength, MONTH_RE, valid } from "@/lib/monitor/dates-extract";

export type InstagramPost = { permalink: string; shortcode: string };

/** Aceita links de post, reel ou IGTV (com ou sem o perfil no caminho) e devolve o endereço canônico. */
export function parseInstagramUrl(raw: string): InstagramPost | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^(www\.|m\.)?instagram\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(?:[A-Za-z0-9._]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})\/?$/);
  if (!m) return null;
  const kind = m[1] === "reels" ? "reel" : m[1];
  return { shortcode: m[2], permalink: `https://www.instagram.com/${kind}/${m[2]}/` };
}

export type PostKind = "evento" | "defesa" | "noticia" | "oportunidade";

export type FoundSpan = { start: string; end: string | null; raw: string; inferredYear: boolean; past: boolean };

export type CaptionAnalysis = {
  title: string;
  /** Legenda limpa (sem emojis e blocos de hashtags), sem a linha usada como título. */
  body: string;
  kind: PostKind;
  kindReason: string;
  /** Categoria do calendário sugerida para eventos. */
  categorySlug: string;
  trainingType: string | null;
  defenseKind: "defesa-mestrado" | "defesa-doutorado" | "qualificacao-mestrado" | "qualificacao-doutorado" | null;
  date: FoundSpan | null;
  deadline: FoundSpan | null;
  time: { start: string; end: string | null; raw: string } | null;
  /** ISO com fuso de Brasília. */
  startsAt: string | null;
  endsAt: string | null;
  allDay: boolean;
  modality: "presencial" | "online" | "hibrida" | null;
  location: string | null;
  onlineUrl: string | null;
  registrationUrl: string | null;
  otherUrls: string[];
  person: { label: string; value: string } | null;
  studentName: string | null;
  advisor: string | null;
  workTitle: string | null;
  warnings: string[];
};

/* ------------------------------------------------------------------ */
/* Limpeza do texto                                                    */
/* ------------------------------------------------------------------ */

const MARKERS: [RegExp, string][] = [
  [/[\u{1F4C5}\u{1F4C6}\u{1F5D3}]\u{FE0F}?/gu, "Data: "],
  [/[\u{23F0}\u{23F1}\u{23F2}\u{231A}\u{1F550}-\u{1F567}]\u{FE0F}?/gu, "Horário: "],
  [/\u{1F4CD}\u{FE0F}?/gu, "Local: "],
];
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}]/gu;

/** Remove emojis (convertendo 📅 ⏰ 📍 em rótulos), linhas só de hashtags/menções e o "#" de hashtags no meio do texto. */
export function cleanCaption(caption: string): string {
  let s = caption.replace(/\r\n?/g, "\n");
  // Cada emoji-rótulo começa uma linha nova (a não ser que já esteja no início da linha)
  for (const [re, label] of MARKERS) s = s.replace(re, (_m, offset: number, str: string) => (/(^|\n)[ \t]*$/.test(str.slice(0, offset)) ? "" : "\n") + label);
  s = s.replace(EMOJI, " ");
  // Emoji sozinho na linha ("📍" e o local na linha de baixo): junta o rótulo ao conteúdo
  s = s.replace(/^[ \t]*(Data|Horário|Local):[ \t]*\n[ \t]*(?=\S)/gm, "$1: ");
  const out: string[] = [];
  for (const raw of s.split("\n")) {
    const line = raw
      .replace(/[ \t ]+/g, " ")
      .trim()
      .replace(/[\s|•·–—]+$/, "");
    // rótulo sem conteúdo ou linha só de pontuação/separador vira linha em branco
    if (/^(Data|Horário|Local):?$/.test(line) || /^[\s.\-_–—•·*~|]*$/.test(line)) {
      out.push("");
      continue;
    }
    // linha só de hashtags e menções
    if (/^([#@][\p{L}\p{N}_.]+[\s,.]*)+$/u.test(line)) continue;
    out.push(line.replace(/(^|\s)#([\p{L}\p{N}_]+)/gu, "$1$2"));
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* ------------------------------------------------------------------ */
/* Datas                                                               */
/* ------------------------------------------------------------------ */

type RawSpan = { start: string; end: string | null; index: number; length: number; inferredYear: boolean };

/** Ano para dia/mês sem ano: o do post, ou o seguinte se a data ficaria mais de 60 dias antes do post. */
function withYear(month: number, day: number, ref: string): string | null {
  const y = Number(ref.slice(0, 4));
  const iso = valid(y, month, day);
  if (!iso) return null;
  return iso < addDaysIso(ref, -60) ? valid(y + 1, month, day) : iso;
}

function endWithYear(startIso: string, month: number, day: number): string | null {
  const y = Number(startIso.slice(0, 4));
  const iso = valid(y, month, day);
  if (!iso) return null;
  return iso < startIso ? valid(y + 1, month, day) : iso;
}

export function findCaptionDates(text: string, ref: string): RawSpan[] {
  const spans: RawSpan[] = findDateSpans(text).map((s) => ({ ...s, inferredYear: false }));
  const t = foldSameLength(text);
  const overlaps = (i: number, l: number) => spans.some((s) => i < s.index + s.length && s.index < i + l);
  const M = MONTH_RE;
  const ord = "(?:º|°|o)?";
  const noYear = "(?![a-z])(?!\\s*(?:de\\s+|/)?\\s*20\\d{2})";
  const conn = "\\s*(?:a|ate|e|-|–|—)\\s*";
  const patterns: { re: RegExp; build: (m: RegExpMatchArray) => [string | null, string | null] }[] = [
    // 30 de março a 2 de abril
    {
      re: new RegExp(`\\b(\\d{1,2})${ord}\\s+de\\s+${M}${conn}(\\d{1,2})${ord}\\s+de\\s+${M}${noYear}`, "g"),
      build: (m) => {
        const s = withYear(MONTHS[m[2]], +m[1], ref);
        return [s, s ? endWithYear(s, MONTHS[m[4]], +m[3]) : null];
      },
    },
    // 22 a 24 de fevereiro | 22 e 23 de fevereiro
    {
      re: new RegExp(`\\b(\\d{1,2})${ord}${conn}(\\d{1,2})${ord}\\s+de\\s+${M}${noYear}`, "g"),
      build: (m) => {
        const s = withYear(MONTHS[m[3]], +m[1], ref);
        return [s, s ? endWithYear(s, MONTHS[m[3]], +m[2]) : null];
      },
    },
    // 15 de março
    {
      re: new RegExp(`\\b(\\d{1,2})${ord}\\s+de\\s+${M}${noYear}`, "g"),
      build: (m) => [withYear(MONTHS[m[2]], +m[1], ref), null],
    },
    // 30/03 a 02/04
    {
      re: new RegExp(`\\b(\\d{1,2})/(\\d{1,2})${conn}(\\d{1,2})/(\\d{1,2})\\b(?!/)`, "g"),
      build: (m) => {
        const s = withYear(+m[2], +m[1], ref);
        return [s, s ? endWithYear(s, +m[4], +m[3]) : null];
      },
    },
    // 22 a 24/02
    {
      re: new RegExp(`\\b(\\d{1,2})${conn}(\\d{1,2})/(\\d{1,2})\\b(?!/)`, "g"),
      build: (m) => {
        const s = withYear(+m[3], +m[1], ref);
        return [s, s ? endWithYear(s, +m[3], +m[2]) : null];
      },
    },
    // 15/03
    { re: /\b(\d{1,2})\/(\d{1,2})\b(?!\/)/g, build: (m) => [withYear(+m[2], +m[1], ref), null] },
  ];
  for (const p of patterns) {
    for (const m of t.matchAll(p.re)) {
      if (overlaps(m.index!, m[0].length)) continue;
      const [a, b] = p.build(m);
      if (!a || (b && b < a)) continue;
      spans.push({ start: a, end: b && b !== a ? b : null, index: m.index!, length: m[0].length, inferredYear: true });
    }
  }
  return spans.sort((x, y) => x.index - y.index);
}

/* ------------------------------------------------------------------ */
/* Horários                                                            */
/* ------------------------------------------------------------------ */

type RawTime = { start: string; end: string | null; index: number; raw: string };

const hhmm = (h: string, m?: string) => {
  const hh = Number(h);
  const mm = m ? Number(m) : 0;
  if (hh > 23 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};

export function findCaptionTimes(text: string): RawTime[] {
  const t = foldSameLength(text);
  const out: RawTime[] = [];
  const isDuration = (index: number, length: number) =>
    /(carga horaria|duracao|total de|com)[\s:]*(de\s*)?$/.test(t.slice(Math.max(0, index - 25), index)) ||
    /^\s*(de\s+)?(carga|duracao|aulas?\b|por semana|semanais|de curso|de atividades|certificad)/.test(t.slice(index + length, index + length + 25));
  // 14h | 14h30 | 14h30min | 19hs | 14:30 (dois-pontos só com minutos colados, para não ler "Turma 2: 15/03")
  const H = "(\\d{1,2})(?::(\\d{2})|\\s?h(?:rs|s)?\\s?(\\d{2})?(?:\\s?min)?)";
  const range = new RegExp(`\\b(?:das?\\s+)?${H}\\s*(?:as|a|ate|-|–|—)\\s*${H}(?![\\p{L}\\d])`, "gu");
  for (const m of t.matchAll(range)) {
    const s = hhmm(m[1], m[2] ?? m[3]);
    const e = hhmm(m[4], m[5] ?? m[6]);
    if (!s || !e || isDuration(m.index!, m[0].length)) continue;
    out.push({ start: s, end: e, index: m.index!, raw: text.slice(m.index!, m.index! + m[0].length) });
  }
  const single = new RegExp(`\\b(?:as\\s+)?${H}(?![\\p{L}\\d])|\\bas\\s+(\\d{1,2})\\s*horas\\b`, "gu");
  for (const m of t.matchAll(single)) {
    if (out.some((o) => m.index! >= o.index && m.index! < o.index + o.raw.length)) continue;
    const s = m[4] ? hhmm(m[4]) : hhmm(m[1], m[2] ?? m[3]);
    if (!s || isDuration(m.index!, m[0].length)) continue;
    out.push({ start: s, end: null, index: m.index!, raw: text.slice(m.index!, m.index! + m[0].length) });
  }
  return out.sort((a, b) => a.index - b.index);
}

/* ------------------------------------------------------------------ */
/* Links, local, pessoas                                               */
/* ------------------------------------------------------------------ */

const URL_RE =
  /\b((?:https?:\/\/|www\.)[^\s<>"'()]+|(?:bit\.ly|forms\.gle|tinyurl\.com|linktr\.ee|doity\.com\.br|even3\.com\.br|sympla\.com\.br|youtu\.be|youtube\.com|meet\.google\.com|zoom\.us|sites\.google\.com|docs\.google\.com)\/[^\s<>"'()]*)/gi;
const ONLINE_HOST = /(youtube\.com|youtu\.be|meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|streamyard\.com|conferenciaweb\.rnp\.br)/i;
const REGISTRATION_HOST = /(forms\.gle|docs\.google\.com\/forms|doity\.com\.br|even3\.com\.br|sympla\.com\.br|eventbrite\.)/i;

function findUrls(text: string): { url: string; line: string }[] {
  const out: { url: string; line: string }[] = [];
  for (const line of text.split("\n")) {
    for (const m of line.matchAll(URL_RE)) {
      let u = m[1].replace(/[.,;:!?)\]]+$/, "");
      if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
      if (/instagram\.com/i.test(u)) continue;
      if (!out.some((o) => o.url === u)) out.push({ url: u, line: foldSameLength(line) });
    }
  }
  return out;
}

function labeledValue(text: string, labels: string): { label: string; value: string } | null {
  const re = new RegExp(`^\\s*(${labels})\\s*:\\s*(.+)$`, "im");
  for (const line of text.split("\n")) {
    const folded = foldSameLength(line);
    const m = folded.match(re);
    if (!m) continue;
    const start = folded.indexOf(":", m.index!) + 1;
    const value = line.slice(start).split(/\s\|\s/)[0].trim().replace(/[.;]$/, "");
    if (value) return { label: line.slice(0, start - 1).trim(), value };
  }
  return null;
}

const ONLINE_WORDS = /\b(online|on-line|virtual|remot[oa]|youtube|google meet|meet\.google|zoom|teams|streamyard|transmissao|transmitid[oa]|webinar|ao vivo)\b/;
const PRESENCIAL_WORDS = /\b(presencial|presencialmente|auditorio|anfiteatro|salao|sala \w|campus|predio|pavilhao)\b/;

/* ------------------------------------------------------------------ */
/* Tipo de post                                                        */
/* ------------------------------------------------------------------ */

const TRAINING: [RegExp, string, string][] = [
  [/\bteorias em debate\b/, "teorias-em-debate", "cursos"],
  [/\b(nvivo|maxqda|atlas\.?ti|stata|spss|rstudio|python|software|iramuteq|gretl)\b/, "software", "cursos"],
  [/\bescrita (cientifica|academica)\b/, "escrita", "cursos"],
  [/\b(minicursos?|mini-cursos?)\b|\bcursos? (?!de (mestrado|doutorado|graduacao|pos|administracao)\b)(de|sobre|intensivo|livre|introdutorio|basico|avancado|online|on-line)\b/, "minicurso", "cursos"],
  [/\b(oficina|workshop)\b/, "oficina", "cursos"],
  [/\b(capacitacao|treinamento)\b/, "capacitacao", "cursos"],
  [/\bseminario\b/, "seminario", "institucionais"],
  [/\b(palestra|aula inaugural|aula magna|mesa[- ]redonda|roda de conversa|webinar|conferencia de abertura)\b/, "palestra", "institucionais"],
];

function detectKind(t: string, hasFutureEvent: boolean, hasDeadline: boolean, noDate: boolean) {
  const defesa = /\bdefesa (publica )?(de |da |do )?(dissertacao|tese|mestrado|doutorado)\b|\bbanca de defesa\b|\bdefendera\b/.test(t);
  const qualif = /\b(exame de )?qualificacao\b/.test(t) && /\b(banca|projeto|dissertacao|tese|mestrad|doutorad|discente|exame de qualificacao)\b/.test(t);
  if (qualif || defesa) {
    const doutorado = /\b(tese|doutorad[oa]|doutorando|doctor)\b/.test(t);
    const kind = qualif && !defesa ? (doutorado ? "qualificacao-doutorado" : "qualificacao-mestrado") : doutorado ? "defesa-doutorado" : "defesa-mestrado";
    return { kind: "defesa" as const, defenseKind: kind as CaptionAnalysis["defenseKind"], reason: qualif && !defesa ? "a legenda fala em exame de qualificação" : "a legenda fala em defesa de dissertação ou tese" };
  }
  if (/\b(edital|processo seletivo|selecao|bolsas?|chamada publica|vagas)\b/.test(t) && hasDeadline && !/\bresultado\b/.test(t))
    return { kind: "oportunidade" as const, defenseKind: null, reason: "a legenda fala em edital, seleção ou bolsa e traz um prazo" };
  // Convite sem data reconhecível continua sendo atividade (a data é preenchida no formulário)
  const invitation = /(convid|participe|sera realizad|acontecera|inscreva|inscricoes|venha|nao perca|save the date)/.test(t);
  if (!hasFutureEvent && !(noDate && invitation))
    return {
      kind: "noticia" as const,
      defenseKind: null,
      reason: /\b(parabens|parabeniza|aprovad[oa]s?|publicou|publicad[oa]|premi|conquist|resultado|homenage|comunicado|informamos|nota)\b/.test(t)
        ? "a legenda é um comunicado ou registro, sem data futura de atividade"
        : "não há data futura de atividade na legenda",
    };
  return { kind: "evento" as const, defenseKind: null, reason: hasFutureEvent ? "a legenda traz data de uma atividade" : "a legenda é um convite para uma atividade" };
}

function eventCategory(t: string, trainingCategory: string | null, isDefenseProject: boolean): string {
  if (isDefenseProject) return "defesas";
  if (trainingCategory) return trainingCategory;
  if (/\b(reuniao|assembleia)\b/.test(t)) return "reunioes";
  if (/\b(confraternizacao|boas-vindas|happy hour|cafe com|integracao|recepcao)\b/.test(t)) return "integracao";
  if (/\b(congresso|enanpad|enapg|enepq|simposio|coloquio|encontro nacional|encontro brasileiro)\b/.test(t)) return "congressos";
  if (/\b(internacional|intercambio|visiting|mobilidade|estrangeir)/.test(t)) return "internacionalizacao";
  if (/\b(laboratorio|lab\b)/.test(t)) return "laboratorios";
  return "institucionais";
}

/* ------------------------------------------------------------------ */
/* Análise                                                             */
/* ------------------------------------------------------------------ */

const DEADLINE_CTX = /(inscri|prazo|submiss|envio|encerr|candidat|ate\s*(o dia\s*)?$)/;
const EVENT_CTX = /(data|dia|quando|realiza|acontece|sera|serao|horario)/;

function lineContext(t: string, index: number) {
  const ls = t.lastIndexOf("\n", index - 1) + 1;
  return t.slice(ls, index);
}

/**
 * @param caption legenda colada pela equipe
 * @param ref data de referência (AAAA-MM-DD): data do post ou hoje — usada só para deduzir o ano quando falta
 */
export function analyzeCaption(caption: string, ref: string): CaptionAnalysis {
  const text = cleanCaption(caption);
  const t = foldSameLength(text);
  const warnings: string[] = [];

  // Título: primeira linha com conteúdo que não seja um rótulo (Data:, Local:...)
  const lines = text.split("\n");
  const GENERIC = /^(convite|atencao|save the date|vem ai|novidade|comunicado|lembrete|fique ligad[oa]|participe|aviso|importante)[!:.\s]*$/;
  const titleIdx = lines.findIndex((l) => /\p{L}{3,}/u.test(l) && !/^(Data|Horário|Local|Link|Inscrições|Inscricoes)\s*:/i.test(l) && !GENERIC.test(foldSameLength(l)));
  let title = titleIdx >= 0 ? lines[titleIdx].replace(/[:\-–—\s]+$/, "").trim() : "";
  if (title.length > 140) title = title.slice(0, 140).replace(/\s+\S*$/, "") + "…";
  const body = (titleIdx >= 0 ? [...lines.slice(0, titleIdx), ...lines.slice(titleIdx + 1)] : lines).join("\n").replace(/^\n+/, "").trim();

  // Datas: separa prazos (inscrições até...) de datas da atividade
  const spans = findCaptionDates(text, ref).map((s) => {
    const ctx = lineContext(t, s.index);
    return { ...s, deadline: DEADLINE_CTX.test(ctx.slice(-45)), labeled: EVENT_CTX.test(ctx.slice(-30)) };
  });
  const toFound = (s: (typeof spans)[number]): FoundSpan => ({
    start: s.start,
    end: s.end,
    raw: text.slice(s.index, s.index + s.length),
    inferredYear: s.inferredYear,
    past: (s.end ?? s.start) < ref,
  });
  const eventSpans = spans.filter((s) => !s.deadline);
  const primary = eventSpans.find((s) => s.labeled) ?? eventSpans[0] ?? null;
  const deadlineSpan = spans.find((s) => s.deadline) ?? null;
  const date = primary ? toFound(primary) : null;
  const deadline = deadlineSpan ? toFound(deadlineSpan) : null;

  // Horário: o que estiver na mesma linha ou logo depois da data; senão, o primeiro do texto
  const times = findCaptionTimes(text);
  const timeNear = primary ? times.find((x) => x.index >= primary.index && x.index - primary.index < 160) : undefined;
  const time = timeNear ?? times[0] ?? null;

  // Links
  const urls = findUrls(text);
  const onlineUrl = urls.find((u) => ONLINE_HOST.test(u.url))?.url ?? null;
  const registrationUrl = urls.find((u) => u.url !== onlineUrl && (REGISTRATION_HOST.test(u.url) || /inscri/.test(u.line)))?.url ?? null;
  const otherUrls = urls.map((u) => u.url).filter((u) => u !== onlineUrl && u !== registrationUrl);
  if (/link (esta |ta )?na bio|link no perfil|link da bio|link na descricao do perfil/.test(t)) warnings.push("A legenda diz que o link está na bio do perfil: copie esse link para o formulário, se for o caso.");

  // Local e modalidade
  let location = labeledValue(text, "local|onde|endereco")?.value ?? null;
  if (!location) {
    const m = t.match(/\b(auditorio|anfiteatro|salao|sala|predio|pavilhao)\b[^\n.;|]{0,70}/);
    if (m) location = text.slice(m.index!, m.index! + m[0].length).replace(/[,\s]+$/, "");
  }
  const locationIsOnline = location ? ONLINE_WORDS.test(foldSameLength(location)) : false;
  if (locationIsOnline) location = null;
  const online = ONLINE_WORDS.test(t) || !!onlineUrl;
  const presencial = PRESENCIAL_WORDS.test(t) || !!location;
  const modality: CaptionAnalysis["modality"] = /\bhibrid[oa]\b/.test(t) || (online && presencial) ? "hibrida" : online ? "online" : presencial ? "presencial" : null;

  // Tipo
  const kindInfo = detectKind(t, !!date && !date.past, !!deadline, !date);
  const training = TRAINING.find(([re]) => re.test(t)) ?? null;
  const isDefenseProject = /\bdefesa (do |de )?projeto\b/.test(t);
  const categorySlug = eventCategory(t, training?.[2] ?? null, isDefenseProject);

  // Pessoas e título do trabalho (bancas)
  const studentName = labeledValue(text, "discente|mestrand[oa]|doutorand[oa]|candidat[oa]|aluno|aluna|estudante")?.value ?? null;
  const advisor = labeledValue(text, "orientador|orientadora|orientacao")?.value ?? null;
  const workTitle =
    labeledValue(text, "titulo|tema|trabalho")?.value?.replace(/^["“'‘]|["”'’]$/g, "") ??
    text.match(/[“"]([^”"\n]{15,300})[”"]/)?.[1] ??
    null;
  const person = labeledValue(text, "palestrante|palestrantes|ministrante|ministrantes|facilitador|facilitadora|convidad[oa]s?|mediacao|mediador|mediadora");

  // Data e hora finais (Brasília, UTC−3)
  let startsAt: string | null = null;
  let endsAt: string | null = null;
  let allDay = false;
  if (date) {
    if (time) {
      startsAt = `${date.start}T${time.start}:00-03:00`;
      if (time.end) endsAt = `${date.end ?? date.start}T${time.end}:00-03:00`;
      else if (date.end) endsAt = `${date.end}T23:59:00-03:00`;
    } else {
      allDay = true;
      startsAt = `${date.start}T00:00:00-03:00`;
      // Dia inteiro: término exclusivo (meia-noite do dia seguinte ao último dia), padrão do calendário
      if (date.end) endsAt = `${addDaysIso(date.end, 1)}T00:00:00-03:00`;
    }
  }

  if (!date && kindInfo.kind !== "noticia") warnings.push("Não encontrei a data da atividade na legenda: preencha no formulário.");
  if (date?.inferredYear) warnings.push(`A legenda não traz o ano de “${date.raw}”: considerei ${date.start.slice(0, 4)}, pela data do post. Confira.`);
  if (date && !time && kindInfo.kind !== "noticia") warnings.push("Não encontrei horário: a atividade foi marcada como de dia inteiro.");
  if (date?.past) warnings.push(`A data encontrada (${date.raw}) já passou em relação à data do post.`);
  if (spans.length > 2) warnings.push(`A legenda tem ${spans.length} datas; usei “${date?.raw ?? deadline?.raw}”. Confira as demais no texto.`);
  if (kindInfo.kind === "defesa" && !studentName) warnings.push("Não encontrei o nome de quem vai defender (rótulo como “Discente:”): preencha no formulário.");

  return {
    title,
    body,
    kind: kindInfo.kind,
    kindReason: kindInfo.reason,
    categorySlug,
    trainingType: training?.[1] ?? null,
    defenseKind: kindInfo.defenseKind,
    date,
    deadline,
    time: time ? { start: time.start, end: time.end, raw: time.raw } : null,
    startsAt,
    endsAt,
    allDay,
    modality,
    location,
    onlineUrl,
    registrationUrl,
    otherUrls,
    person,
    studentName,
    advisor,
    workTitle,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Formulários pré-preenchidos                                         */
/* ------------------------------------------------------------------ */

export type PrefillOption = { kind: PostKind; label: string; href: string; recommended: boolean };

const KIND_LABEL: Record<PostKind, string> = {
  evento: "Atividade no calendário",
  defesa: "Defesa ou qualificação",
  noticia: "Notícia",
  oportunidade: "Edital ou oportunidade",
};

/** Endereços dos formulários de cadastro já preenchidos com o que foi lido na legenda. */
export function prefillOptions(a: CaptionAnalysis, post: InstagramPost): PrefillOption[] {
  const postLink = `Post no Instagram do PPGAdm | ${post.permalink}`;
  const make = (kind: PostKind, path: string, fields: Record<string, string | null | undefined | false>) => {
    const p = new URLSearchParams({ origem: "instagram" });
    for (const [k, v] of Object.entries(fields)) if (v) p.set(k, v);
    return { kind, label: KIND_LABEL[kind], href: `${path}?${p}`, recommended: kind === a.kind };
  };
  const linkLines = [postLink, ...a.otherUrls.map((u) => `Link citado no post | ${u}`)].join("\n");
  const options: PrefillOption[] = [
    make("evento", "/admin/eventos/novo", {
      title: a.title,
      categorySlug: a.categorySlug,
      description: a.body,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      allDay: a.allDay && "1",
      modality: a.modality,
      location: a.location,
      onlineUrl: a.onlineUrl,
      registrationUrl: a.registrationUrl,
      responsible: a.person?.value,
      links: linkLines,
      trainingType: a.trainingType,
    }),
    make("defesa", "/admin/defesas/novo", {
      studentName: a.studentName,
      title: a.workTitle ?? a.title,
      kind: a.defenseKind ?? (/\b(tese|doutor)/i.test(a.body) ? "defesa-doutorado" : "defesa-mestrado"),
      advisor: a.advisor,
      startsAt: a.allDay ? null : a.startsAt,
      modality: a.modality,
      location: a.location,
      streamUrl: a.onlineUrl,
      invitationUrl: post.permalink,
    }),
    make("noticia", "/admin/noticias/novo", {
      title: a.title,
      kind: "noticia",
      summary: a.body.split(/\n\s*\n/)[0]?.slice(0, 400),
      body: `${a.body}\n\nPublicado originalmente no Instagram do PPGAdm: ${post.permalink}`,
    }),
    make("oportunidade", "/admin/oportunidades/novo", {
      title: a.title,
      description: `${a.body}\n\nDivulgado no Instagram do PPGAdm: ${post.permalink}`,
      deadline: a.deadline?.end ?? a.deadline?.start,
      officialUrl: a.registrationUrl ?? a.otherUrls[0],
    }),
  ];
  return options.sort((x, y) => Number(y.recommended) - Number(x.recommended));
}
