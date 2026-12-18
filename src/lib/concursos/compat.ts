/**
 * Análise de compatibilidade acadêmica entre os requisitos de um edital e um perfil de formação.
 *
 * Princípios:
 * - Só conta como "compatível" o que o texto do edital atende expressamente.
 * - Áreas afins/correlatas, titulações em andamento e textos ambíguos resultam em "possivelmente compatível".
 * - A combinação importa: mestrado em Administração não supre graduação exigida em outra área.
 * - Sem requisitos localizados no texto, o resultado é "possivelmente compatível" com o aviso correspondente.
 * A análise é informativa; a elegibilidade definitiva é a do edital oficial.
 *
 * Este módulo não acessa banco nem rede: é usado no servidor e no navegador (perfil pessoal local).
 */
import type { ConcursoEvidence, ConcursoPosition } from "@/db/schema";
import { EDUCATION_RANK, STANDARD_PROFILES } from "./catalog";

export type CompatLevel = "compativel" | "possivel" | "incompativel";
export type AreaKind = "administracao" | "administracao_publica" | "correlata" | "outra";
export type DegreeInfo = { area: AreaKind; status: "concluido" | "andamento"; course?: string | null; expected?: string | null };

export type CompatProfile = {
  medio: boolean;
  tecnico?: { course?: string | null } | null;
  graduacao?: DegreeInfo | null;
  especializacao?: DegreeInfo | null;
  mestrado?: DegreeInfo | null;
  doutorado?: DegreeInfo | null;
};

type AreaReq = { any: boolean; adm: boolean; admPub: boolean; csa: boolean; correlatas: boolean; other: boolean };

export type Requirement = {
  /** Algum requisito de formação foi identificado no texto. */
  known: boolean;
  minEducation: string | null;
  graduation: AreaReq | null;
  postgrad: (AreaReq & { level: "especializacao" | "mestrado" | "doutorado"; minimum: boolean }) | null;
  technicalArea: string | null;
  valuesTitles: boolean;
};

export type CompatResult = { level: CompatLevel; reasons: string[] };
export type PositionCompat = CompatResult & { position: string; evidence: ConcursoEvidence | null };

const RANK: Record<CompatLevel, number> = { incompativel: 0, possivel: 1, compativel: 2 };
const worst = (a: CompatLevel, b: CompatLevel): CompatLevel => (RANK[a] <= RANK[b] ? a : b);
export const bestLevel = (a: CompatLevel, b: CompatLevel): CompatLevel => (RANK[a] >= RANK[b] ? a : b);

const f = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");

/** Nomes de cargos que contêm palavras de requisito ("técnico em", "administração") e confundiriam a leitura. */
const CARGO_NOISE = /tecnico em assuntos educacionais|assistente em administracao|auxiliar em administracao|tecnico[- ]administrativo(s)?( em educacao)?|agente administrativo|analista administrativo|administrador hospitalar|tecnico de laboratorio|tecnico de tecnologia da informacao/g;

function areaReq(clause: string): AreaReq {
  const c = clause;
  const any = /qualquer (area|curso|formacao|graduacao)|todas as areas|area de formacao (livre|nao especificada)|em qualquer|area nao especificada/.test(c);
  const admPub = /administracao publica|gestao publica|politicas publicas|campo de publicas|gestao de politicas|gestao governamental|gestao social/.test(c);
  const adm = /\badministracao\b(?! publica)|\badministracao de empresas\b|\bciencias administrativas\b/.test(c.replace(/administracao publica/g, ""));
  const csa = /ciencias sociais aplicadas/.test(c);
  const correlatas = /areas? (afins|correlatas|correlacionadas|relacionadas|conexas)|\bafins\b|\bcorrelat/.test(c);
  const other = !any && !adm && !admPub && !csa && /\bem\s+(?!nivel|grau|curso|instituic|ensino|carater|conformidade|vigor|exercicio|caso|razao|funcao|toda?s?\b|qualquer|andamento|conclusao|regime|territorio|orgao|data)[a-z]{4,}/.test(c);
  return { any, adm, admPub, csa, correlatas, other };
}

/** Trecho que segue uma palavra-chave até o próximo marcador forte. */
function clauseAfter(text: string, re: RegExp, max = 220): string | null {
  const m = re.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index, m.index + max);
  const stop = rest.slice(m[0].length).search(/;|\. [a-z]|\n|\b(e|com) (titulo|titulacao)\b|,?\s*\b(e|com|alem de)\s+(mestrado|doutorado|especializacao|titulo de (mestre|doutor))\b/);
  return stop >= 0 ? rest.slice(0, m[0].length + stop) : rest;
}

/** Interpreta o texto de requisitos de um cargo. */
export function parseRequirement(rawText: string | null | undefined, educationHint?: string | null): Requirement {
  const text = f(rawText ?? "").replace(CARGO_NOISE, " ");
  const req: Requirement = { known: false, minEducation: null, graduation: null, postgrad: null, technicalArea: null, valuesTitles: false };
  req.valuesTitles = /prova de titulos|avaliacao de titulos|retribuicao por titulacao|incentivo a qualificacao/.test(text);

  // Pós-graduação: o menor nível citado como alternativa ("mestrado ou doutorado") é o exigido.
  const dout = clauseAfter(text, /(doutorado|titulo de doutor|grau de doutor)/);
  const mest = clauseAfter(text, /(mestrado|titulo de mestre|grau de mestre)/);
  const esp = clauseAfter(text, /(especializacao|pos-graduacao lato sensu)/);
  const alt = /(mestrado|mestre)\s+(ou|e\/ou)\s+(doutorado|doutor)|(doutorado|doutor)\s+(ou|e\/ou)\s+(mestrado|mestre)/.test(text);
  const minimum = /no minimo|minima de|ou superior|ou doutorado|ou titulo superior/.test(text);
  if (mest && (alt || !dout)) req.postgrad = { level: "mestrado", minimum: minimum || alt, ...areaReq(mest) };
  else if (dout) req.postgrad = { level: "doutorado", minimum, ...areaReq(dout) };
  else if (esp && /(exige|requisito|exigida|obrigatori)/.test(text)) req.postgrad = { level: "especializacao", minimum, ...areaReq(esp) };

  // Graduação
  const gradRe = /(graduacao|bacharelado|bacharel|licenciatura|curso superior|nivel superior|ensino superior|diploma de)/;
  const grad = clauseAfter(text, gradRe);
  if (grad) req.graduation = areaReq(grad);

  // Médio / técnico
  const tec = clauseAfter(text, /(curso tecnico|nivel tecnico|formacao tecnica|tecnico em|tecnico de nivel medio)/, 140);
  if (tec) req.technicalArea = tec;

  if (req.postgrad) req.minEducation = req.postgrad.level;
  else if (req.graduation) req.minEducation = "superior";
  else if (tec) req.minEducation = "tecnico";
  else if (/(ensino medio|nivel medio|segundo grau|2o grau|medio completo)/.test(text)) req.minEducation = "medio";
  else if (/ensino fundamental/.test(text)) req.minEducation = "fundamental";

  if (!req.minEducation && educationHint && EDUCATION_RANK[educationHint]) {
    req.minEducation = educationHint;
    if (educationHint === "superior") req.graduation = { any: false, adm: false, admPub: false, csa: false, correlatas: false, other: false };
  }
  req.known = !!req.minEducation;
  return req;
}

function areaCheck(req: AreaReq, deg: DegreeInfo, what: string): CompatResult {
  if (req.any) return { level: "compativel", reasons: [`Aceita ${what} em qualquer área`] };
  const a = deg.area;
  if ((req.adm && a === "administracao") || (req.admPub && a === "administracao_publica")) return { level: "compativel", reasons: [`Exige ${what} na sua área`] };
  if (req.csa && (a === "administracao" || a === "administracao_publica")) return { level: "compativel", reasons: [`Aceita ${what} em Ciências Sociais Aplicadas`] };
  if ((req.adm && a === "administracao_publica") || (req.admPub && a === "administracao")) return { level: "possivel", reasons: [`Exige ${what} em ${req.adm ? "Administração" : "Administração Pública/Gestão Pública"}; verifique se sua formação é aceita`] };
  if (req.correlatas && (a === "administracao" || a === "administracao_publica" || a === "correlata")) return { level: "possivel", reasons: [`Admite ${what} em áreas afins; a aceitação depende de interpretação do edital`] };
  if (req.csa && a === "correlata") return { level: "possivel", reasons: [`Aceita ${what} em Ciências Sociais Aplicadas; confira se sua área se enquadra`] };
  if (!req.adm && !req.admPub && !req.csa && !req.other && !req.correlatas) return { level: "possivel", reasons: [`Exige ${what}, sem área identificada automaticamente`] };
  return { level: "incompativel", reasons: [`Exige ${what} em área específica diferente da sua`] };
}

const PG_LABEL = { especializacao: "especialização", mestrado: "mestrado", doutorado: "doutorado" } as const;

/** Compara um requisito com um perfil. */
export function evaluate(req: Requirement, p: CompatProfile): CompatResult {
  if (!req.known) return { level: "possivel", reasons: ["Requisitos de formação não localizados automaticamente; confira o edital oficial"] };
  let level: CompatLevel = "compativel";
  const reasons: string[] = [];
  const add = (r: CompatResult) => {
    level = worst(level, r.level);
    reasons.push(...r.reasons);
  };
  const hasAnyHigher = !!(p.graduacao || p.especializacao || p.mestrado || p.doutorado);

  switch (req.minEducation) {
    case "fundamental":
    case "medio":
      add(p.medio || p.tecnico || hasAnyHigher ? { level: "compativel", reasons: [`Exige ${req.minEducation === "medio" ? "ensino médio" : "ensino fundamental"}`] } : { level: "incompativel", reasons: ["Exige ensino médio completo"] });
      return { level, reasons };
    case "tecnico":
      if (p.tecnico) add({ level: "possivel", reasons: ["Exige curso técnico; confira se a área do seu curso é a pedida"] });
      else if (hasAnyHigher) add({ level: "possivel", reasons: ["Exige formação técnica específica; formação superior só é aceita se o edital previr"] });
      else add({ level: "incompativel", reasons: ["Exige curso técnico"] });
      return { level, reasons };
  }

  if (req.graduation) {
    if (!p.graduacao) add({ level: "incompativel", reasons: ["Exige graduação"] });
    else {
      add(areaCheck(req.graduation, p.graduacao, "graduação"));
      if (p.graduacao.status === "andamento") add({ level: "possivel", reasons: ["Sua graduação está em andamento: confira quando o edital exige o diploma"] });
    }
  }

  if (req.postgrad) {
    const lvl = req.postgrad.level;
    const own = lvl === "doutorado" ? p.doutorado : lvl === "mestrado" ? p.mestrado : p.especializacao;
    const higher = lvl === "mestrado" ? p.doutorado : lvl === "especializacao" ? p.mestrado ?? p.doutorado : null;
    const deg = own ?? higher;
    if (!deg) add({ level: "incompativel", reasons: [`Exige ${PG_LABEL[lvl]}`] });
    else {
      add(areaCheck(req.postgrad, deg, PG_LABEL[lvl]));
      if (!own && higher && !req.postgrad.minimum) add({ level: "possivel", reasons: [`Exige ${PG_LABEL[lvl]}; sua titulação é superior, mas o edital não diz expressamente que a aceita`] });
      if (deg.status === "andamento") add({ level: "possivel", reasons: [`Seu ${PG_LABEL[lvl]} está em andamento: confira se o título é exigido na inscrição ou só na posse`] });
    }
  }
  if (!reasons.length) reasons.push("Requisitos atendidos");
  return { level, reasons };
}

/** Texto de requisitos de um cargo (com recurso ao trecho geral do edital). */
export function positionRequirementText(p: ConcursoPosition, fallback?: string | null): string {
  const own = [p.requiredDegree, p.requiredTitle].filter(Boolean).join(". ");
  return own || fallback || "";
}

export type ConcursoForCompat = {
  positions: ConcursoPosition[];
  requirementsText: string | null;
  minEducation: string | null;
  evidence?: { fields?: Record<string, ConcursoEvidence> } | null;
};

/** Compatibilidade por cargo, com o trecho do edital usado como evidência. */
export function compatByPosition(c: ConcursoForCompat, profile: CompatProfile): PositionCompat[] {
  const generalEvidence = c.evidence?.fields?.requisitos ?? null;
  const positions = c.positions.length ? c.positions : [{ title: "Cargo único / não detalhado", education: c.minEducation } as ConcursoPosition];
  return positions.map((p) => {
    const text = positionRequirementText(p, c.positions.length <= 1 ? c.requirementsText : null);
    const r = evaluate(parseRequirement(text, p.education ?? (c.positions.length <= 1 ? c.minEducation : null)), profile);
    const evidence: ConcursoEvidence | null = p.requiredDegree || p.requiredTitle ? { snippet: [p.requiredDegree, p.requiredTitle].filter(Boolean).join(" — "), page: p.requirementsPage ?? null } : generalEvidence;
    return { ...r, position: p.title, evidence };
  });
}

export function overallCompat(c: ConcursoForCompat, profile: CompatProfile): PositionCompat {
  const list = compatByPosition(c, profile);
  return list.reduce((best, x) => (RANK[x.level] > RANK[best.level] ? x : best), list[0]);
}

const deg = (area: AreaKind): DegreeInfo => ({ area, status: "concluido" });

export function standardProfile(key: string): CompatProfile {
  const base: CompatProfile = { medio: true };
  const area: AreaKind = key.endsWith("_adm") ? "administracao" : key.endsWith("_adm_pub") ? "administracao_publica" : key.endsWith("_correlata") ? "correlata" : "outra";
  if (key === "ensino_medio") return base;
  if (key === "tecnico") return { ...base, tecnico: { course: null } };
  if (key.startsWith("bach_") || key === "grad_qualquer") return { ...base, graduacao: deg(area) };
  if (key.startsWith("mestre_")) return { ...base, graduacao: deg(area), mestrado: deg(area) };
  if (key.startsWith("doutor_")) return { ...base, graduacao: deg(area), mestrado: deg(area), doutorado: deg(area) };
  return base;
}

/** Compatibilidade do concurso com os 13 perfis-padrão (exibida na página de cada concurso). */
export function standardCompat(c: ConcursoForCompat): Record<string, PositionCompat> {
  return Object.fromEntries(Object.keys(STANDARD_PROFILES).map((k) => [k, overallCompat(c, standardProfile(k))]));
}

/** Etiquetas de relevância derivadas dos requisitos (filtros "compatível com Administração" e "multidisciplinar"). */
export function relevanceTags(c: ConcursoForCompat): string[] {
  const tags = new Set<string>();
  const texts = c.positions.length ? c.positions.map((p) => positionRequirementText(p, c.positions.length <= 1 ? c.requirementsText : null)) : [c.requirementsText ?? ""];
  for (const t of texts) {
    const r = parseRequirement(t);
    for (const a of [r.graduation, r.postgrad]) {
      if (!a) continue;
      if (a.adm) tags.add("administracao");
      if (a.admPub) tags.add("administracao-publica");
      if (a.csa) tags.add("ciencias-sociais-aplicadas");
      if (a.correlatas) tags.add("areas-correlatas");
    }
    if (r.graduation?.any) tags.add("multidisciplinar");
    if (r.postgrad?.any) tags.add("pos-qualquer-area");
    if (r.valuesTitles) tags.add("valoriza-titulacao");
  }
  return [...tags];
}

export const ADM_TITLE_RE = /administra[cç][aã]o|administrador|gest[aã]o|gestor|planejamento|or[cç]amento|pol[ií]ticas p[uú]blicas|assuntos educacionais|projetos/i;

/**
 * Nível de compatibilidade com o "melhor" perfil de Administração (filtro público).
 * Devolve null quando o concurso não tem relação identificável com Administração
 * (ex.: cargo de nível médio sem vínculo com a área), para não inflar o filtro.
 */
export function adminCompatLevel(c: ConcursoForCompat & { title?: string }): CompatLevel | null {
  const tags = relevanceTags(c);
  const related =
    tags.some((t) => ["administracao", "administracao-publica", "ciencias-sociais-aplicadas", "multidisciplinar", "pos-qualquer-area"].includes(t)) ||
    c.positions.some((p) => ADM_TITLE_RE.test(`${p.title} ${p.area ?? ""}`)) ||
    (!c.positions.length && ADM_TITLE_RE.test(c.title ?? ""));
  if (!related) return null;
  let best: CompatLevel = "incompativel";
  for (const k of ["bach_adm", "bach_adm_pub", "mestre_adm", "mestre_adm_pub", "doutor_adm", "doutor_adm_pub"]) best = bestLevel(best, overallCompat(c, standardProfile(k)).level);
  return best;
}
