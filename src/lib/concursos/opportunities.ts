/**
 * Oportunidades = cargos. Cada edital é um registro em "concursos"; a listagem pública mostra um item
 * por cargo, mas indicadores de editais e de vagas contam cada edital uma única vez.
 * Funções puras (sem banco), usadas na página, na API, nas exportações e nos testes.
 */
import type { concursos, ConcursoPosition } from "@/db/schema";
import { addDaysIso, daysUntil, TIMEZONE, todayIso } from "@/lib/dates";
import { fold } from "@/lib/text";
import { EDUCATION_RANK, FEDERAL_EDUCATION_TYPES, UF_REGION, UNCONFIRMED_STAGES } from "./catalog";
import { adminCompatLevel, ADM_TITLE_RE, overallCompat, parseRequirement, positionRequirementText, relevanceTags, standardProfile, type CompatLevel } from "./compat";
import { immediateVacancies } from "./identity";
import { isNearVicosa } from "./proximity";

type Row = typeof concursos.$inferSelect;

export type Phase = "aberta" | "em_breve" | "sem_prazo" | "encerrada" | "suspensa" | "cancelada" | "prevista";

/** Titulação: o que é exigido para a posse e o que só aumenta a remuneração ou pontua em títulos. */
export type TitleRole = { minimum: string | null; raisesPay: boolean; scores: boolean };

export type Opportunity = {
  key: string;
  index: number;
  c: Row;
  p: ConcursoPosition;
  /** O cadastro do edital não traz os cargos detalhados. */
  undetailed: boolean;
  phase: Phase;
  requirement: string | null;
  title: TitleRole;
  tags: string[];
  admLevel: CompatLevel | null;
  groups: string[];
  vacancies: number | null;
  reserve: boolean;
  reserveCount: number | null;
  salary: number | null;
  weeklyHours: number | null;
  fee: number | null;
  free: boolean;
  location: string | null;
};

export const TABS: [string, string][] = [
  ["todos", "Todos"],
  ["docencia", "Docência"],
  ["tecnicos", "Técnicos administrativos"],
  ["gestao", "Gestão pública"],
  ["multidisciplinares", "Multidisciplinares"],
  ["medio", "Nível médio"],
  ["seletivos", "Processos seletivos"],
  ["proximas", "Próximas inscrições"],
  ["encerrados", "Encerrados"],
];

export const QUICK: [string, string][] = [
  ["adm", "Aceita Administração"],
  ["qualquer", "Aceita qualquer graduação"],
  ["mestrado", "Aceita mestrado"],
  ["doutorado", "Exige doutorado"],
  ["mg", "Minas Gerais"],
  ["vicosa", "Próximo a Viçosa"],
  ["gratis", "Inscrições gratuitas"],
  ["ultimos", "Últimos dias"],
  ["novos", "Adicionado recentemente"],
];

const timeFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Situação calculada na leitura, em horário de Brasília (inclusive o horário-limite do último dia). */
export function phaseOf(c: Pick<Row, "stage" | "registrationStart" | "registrationEnd" | "registrationEndTime">, now = new Date()): Phase {
  if (UNCONFIRMED_STAGES.has(c.stage)) return "prevista";
  if (c.stage === "suspenso") return "suspensa";
  if (c.stage === "cancelado") return "cancelada";
  if (c.stage === "encerrado") return "encerrada";
  const day = todayIso(now);
  if (c.registrationEnd && c.registrationEnd < day) return "encerrada";
  if (c.registrationEnd === day && c.registrationEndTime && timeFmt.format(now) > c.registrationEndTime) return "encerrada";
  if (c.registrationStart && c.registrationStart > day) return "em_breve";
  return c.registrationEnd ? "aberta" : "sem_prazo";
}

export type Badge = { label: string; tone: "ok" | "review" | "closed" | "" };

export function badgesFor(o: Pick<Opportunity, "c" | "phase" | "vacancies" | "reserve">, now = new Date()): Badge[] {
  const out: Badge[] = [];
  const left = o.c.registrationEnd ? daysUntil(o.c.registrationEnd, now) : null;
  if (o.phase === "aberta") {
    if (left === 0) out.push({ label: "Encerra hoje", tone: "review" });
    else {
      out.push({ label: "Inscrições abertas", tone: "ok" });
      if (left != null && left <= 7) out.push({ label: "Últimos dias", tone: "review" });
    }
  } else if (o.phase === "em_breve") out.push({ label: "Inscrições em breve", tone: "" });
  else if (o.phase === "sem_prazo") out.push({ label: "Prazo não informado", tone: "review" });
  else if (o.phase === "encerrada") out.push({ label: "Encerrado", tone: "closed" });
  else if (o.phase === "suspensa") out.push({ label: "Suspenso", tone: "closed" });
  else if (o.phase === "cancelada") out.push({ label: "Cancelado", tone: "closed" });
  else out.push({ label: o.c.stage === "autorizado" ? "Autorizado, sem edital" : "Previsto, sem edital", tone: "review" });
  if (o.c.rectifications?.length) out.push({ label: "Retificado", tone: "" });
  if (o.c.extended) out.push({ label: "Prorrogado", tone: "" });
  if (o.reserve && !o.vacancies) out.push({ label: "Cadastro de reserva", tone: "" });
  if (!o.c.confirmedOfficial && o.phase !== "prevista") out.push({ label: "Não confirmado na fonte oficial", tone: "review" });
  return out;
}

const EDU_INSTITUTIONS = new Set([...FEDERAL_EDUCATION_TYPES, "universidade_estadual"]);

/** Valor único de um texto livre de taxa ("R$ 100,00"). Faixas e textos sem valor devolvem nulo. */
function singleFee(text: string | null | undefined): number | null {
  const all = new Set([...(text ?? "").matchAll(/(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})/g)].map((m) => Number(`${m[1].replace(/\./g, "")}.${m[2]}`)));
  return all.size === 1 ? [...all][0] : null;
}

export function toOpportunities(c: Row, now = new Date()): Opportunity[] {
  const undetailed = !c.positions?.length;
  const list: ConcursoPosition[] = undetailed
    ? [{ title: c.title, education: c.minEducation, vacancies: c.vacancies, reserve: c.reserveList, salaryBase: c.salaryMin, weeklyHours: c.weeklyHours }]
    : c.positions;
  const single = list.length === 1;
  const computed = phaseOf(c, now);
  // Arquivado fica só no histórico ("Encerrados"), qualquer que seja a etapa gravada
  const phase: Phase = c.status === "arquivado" && computed !== "cancelada" ? "encerrada" : computed;
  return list.map((p, index) => {
    const requirement = positionRequirementText(p, single ? c.requirementsText : null) || null;
    const input = { positions: undetailed ? [] : [p], requirementsText: single ? c.requirementsText : null, minEducation: p.education ?? (single ? c.minEducation : null), title: c.title };
    const req = parseRequirement(requirement, p.education);
    // Escolaridade de pós-graduação informada no cadastro prevalece ("especialização ou mestrado" exige especialização)
    const informed = (EDUCATION_RANK[p.education ?? ""] ?? 0) >= 5 ? p.education! : null;
    const minimum = informed ?? [req.postgrad?.level, req.minEducation, p.education].filter((x): x is string => !!x).sort((a, b) => (EDUCATION_RANK[b] ?? 0) - (EDUCATION_RANK[a] ?? 0))[0] ?? null;
    const tags = [...new Set([...relevanceTags(input), ...(undetailed ? c.tags ?? [] : [])])];
    const docente = p.career === "docente" || /^professor/i.test(p.title) || (undetailed && c.careers.includes("docente"));
    const rank = EDUCATION_RANK[minimum ?? ""] ?? 0;
    const groups: string[] = [];
    if (docente) groups.push("docencia");
    if (!docente && EDU_INSTITUTIONS.has(c.institutionType)) groups.push("tecnicos");
    if (!docente && rank >= 4 && (tags.includes("administracao") || tags.includes("administracao-publica") || ADM_TITLE_RE.test(`${p.title} ${p.area ?? ""}`))) groups.push("gestao");
    if (!docente && tags.includes("multidisciplinar")) groups.push("multidisciplinares");
    if (rank === 2 || rank === 3) groups.push("medio");
    if (c.nature !== "concurso_publico") groups.push("seletivos");
    return {
      key: `${c.id}-${index}`,
      index,
      c,
      p,
      undetailed,
      phase,
      requirement,
      title: {
        minimum,
        raisesPay: !!(p.titleBonus || c.titleBonusText || c.qualificationIncentive),
        scores: !!(c.titlesCriteria || c.titleRules?.length || /t[ií]tulos/i.test(c.stagesText ?? "")),
      },
      tags,
      admLevel: adminCompatLevel(input),
      groups,
      vacancies: p.vacancies ?? null,
      reserve: !!p.reserve,
      reserveCount: p.reserveCount ?? null,
      salary: p.salaryBase ?? null,
      weeklyHours: p.weeklyHours ?? c.weeklyHours ?? null,
      fee: p.fee ?? singleFee(c.feeText),
      free: p.fee === 0 || /gratuit|n[aã]o haver[aá] (cobran[cç]a|taxa)/i.test(c.feeText ?? ""),
      location: p.location ?? ([c.municipality, c.uf].filter(Boolean).join("/") || null),
    };
  });
}

/** Indicadores: cada edital e cada vaga contam uma vez, mesmo quando o edital tem vários cargos. */
export function indicators(ops: Opportunity[], now = new Date()) {
  const day = todayIso(now);
  const open = new Map(ops.filter((o) => o.phase === "aberta").map((o) => [o.c.id, o.c]));
  const next = ops.filter((o) => o.phase === "aberta" || o.phase === "em_breve");
  return {
    editaisAbertos: open.size,
    vagasImediatas: [...open.values()].reduce((s, c) => s + (immediateVacancies(c) ?? 0), 0),
    mestres: next.filter((o) => o.title.minimum === "mestrado").length,
    doutores: next.filter((o) => o.title.minimum === "doutorado").length,
    minasGerais: next.filter((o) => o.c.uf === "MG").length,
    encerrando: [...open.values()].filter((c) => c.registrationEnd && c.registrationEnd <= addDaysIso(day, 7)).length,
    cargos: next.length,
  };
}

export type OpportunityFilters = {
  aba: string;
  q?: string;
  instituicao?: string;
  cargo?: string;
  uf: string[];
  municipio?: string;
  regiao?: string;
  escolaridade?: string;
  titulacao?: string;
  area?: string;
  salario?: number;
  salario_ate?: number;
  jornada?: number;
  esfera?: string;
  tipo?: string;
  federal_ensino: boolean;
  regime?: string;
  natureza?: string;
  carreira?: string;
  banca?: string;
  inscricoes_de?: string;
  inscricoes_ate?: string;
  vagas?: "imediatas" | "reserva";
  perfil?: string;
  /** Dedicação exclusiva. */
  de?: boolean;
  confirmados?: boolean;
  rapido: string[];
  ordem: "prazo" | "remuneracao" | "publicacao" | "vagas";
};

/** Cargos exibidos em cada aba. "Todos" reúne os editais publicados e ainda não encerrados. */
export function inTab(o: Opportunity, aba: string): boolean {
  if (o.phase === "prevista") return aba === "previstos";
  const closed = o.phase === "encerrada" || o.phase === "cancelada";
  if (aba === "encerrados") return closed;
  if (closed || aba === "previstos") return false;
  if (aba === "proximas") return o.phase === "em_breve";
  return aba === "todos" || o.groups.includes(aba);
}

export function quickMatch(o: Opportunity, k: string, now = new Date()): boolean {
  switch (k) {
    case "adm":
      return !!o.admLevel && o.admLevel !== "incompativel" && (EDUCATION_RANK[o.title.minimum ?? ""] ?? 0) >= 4;
    case "qualquer":
      return o.tags.includes("multidisciplinar");
    case "mestrado":
      return o.title.minimum === "mestrado";
    case "doutorado":
      return o.title.minimum === "doutorado";
    case "mg":
      return o.c.uf === "MG";
    case "vicosa":
      return isNearVicosa(o.c.uf, o.c.municipality, o.p.location);
    case "gratis":
      return o.free;
    case "ultimos":
      return o.phase === "aberta" && !!o.c.registrationEnd && daysUntil(o.c.registrationEnd, now) <= 7;
    case "novos":
      return +(o.c.approvedAt ?? o.c.firstSeenAt) >= +now - 7 * 86_400_000;
    default:
      return true;
  }
}

export function filterOpportunities(ops: Opportunity[], f: OpportunityFilters, now = new Date()): Opportunity[] {
  const words = f.q ? fold(f.q).split(/\s+/).filter(Boolean) : [];
  const has = (hay: (string | null | undefined)[], needle: string) => fold(hay.filter(Boolean).join(" ")).includes(fold(needle));
  return ops.filter((o) => {
    const { c, p } = o;
    if (!inTab(o, f.aba)) return false;
    if (words.length) {
      const hay = fold([p.title, p.area, p.code, o.requirement, c.title, c.institution, c.institutionAcronym, c.municipality, p.location, c.organizer, c.summary, c.editalNumber].filter(Boolean).join(" "));
      if (!words.every((w) => hay.includes(w))) return false;
    }
    if (f.instituicao && !has([c.institution, c.institutionAcronym], f.instituicao)) return false;
    if (f.cargo && !has([p.title, p.area], f.cargo)) return false;
    if (f.uf.length && !(c.uf && f.uf.includes(c.uf))) return false;
    if (f.municipio && !has([c.municipality, p.location], f.municipio)) return false;
    if (f.regiao && !(c.uf && UF_REGION[c.uf] === f.regiao)) return false;
    const min = o.title.minimum;
    if (f.escolaridade && ((EDUCATION_RANK[min ?? ""] ?? 0) >= 4 ? "superior" : min) !== f.escolaridade) return false;
    if (f.titulacao && min !== f.titulacao) return false;
    if (f.area && !o.tags.includes(f.area)) return false;
    if (f.salario && !((o.salary ?? -1) >= f.salario)) return false;
    if (f.salario_ate && !(o.salary != null && o.salary <= f.salario_ate)) return false;
    if (f.jornada && !(o.weeklyHours != null && o.weeklyHours <= f.jornada)) return false;
    if (f.esfera && c.sphere !== f.esfera) return false;
    if (f.tipo && c.institutionType !== f.tipo) return false;
    if (f.federal_ensino && !FEDERAL_EDUCATION_TYPES.has(c.institutionType)) return false;
    if (f.regime && c.regime !== f.regime) return false;
    if (f.natureza && c.nature !== f.natureza) return false;
    if (f.carreira && (p.career ?? (o.undetailed ? c.careers[0] : null)) !== f.carreira) return false;
    if (f.banca && fold(c.organizer ?? "") !== fold(f.banca)) return false;
    // Período: inscrições que ocorrem, ao menos em parte, dentro do intervalo
    if (f.inscricoes_de && !(c.registrationEnd && c.registrationEnd >= f.inscricoes_de)) return false;
    const first = c.registrationStart ?? c.registrationEnd;
    if (f.inscricoes_ate && !(first && first <= f.inscricoes_ate)) return false;
    if (f.de && !(p.exclusiveDedication ?? c.exclusiveDedication)) return false;
    if (f.confirmados && !c.confirmedOfficial) return false;
    if (f.vagas === "imediatas" && !o.vacancies) return false;
    if (f.vagas === "reserva" && !o.reserve) return false;
    if (f.perfil) {
      const lv = overallCompat({ positions: o.undetailed ? [] : [p], requirementsText: c.requirementsText, minEducation: c.minEducation }, standardProfile(f.perfil)).level;
      if (lv === "incompativel") return false;
    }
    return f.rapido.every((k) => quickMatch(o, k, now));
  });
}

const PHASE_ORDER: Record<Phase, number> = { aberta: 0, em_breve: 1, sem_prazo: 2, suspensa: 3, prevista: 4, encerrada: 5, cancelada: 6 };

export function sortOpportunities(ops: Opportunity[], ordem: OpportunityFilters["ordem"]): Opportunity[] {
  const tie = (a: Opportunity, b: Opportunity) => a.c.id - b.c.id || a.index - b.index;
  const deadline = (a: Opportunity, b: Opportunity) => {
    const ph = PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
    if (ph) return ph;
    if (a.phase === "encerrada") return (b.c.registrationEnd ?? "").localeCompare(a.c.registrationEnd ?? "") || tie(a, b);
    return (a.c.registrationEnd ?? "9999").localeCompare(b.c.registrationEnd ?? "9999") || tie(a, b);
  };
  const added = (o: Opportunity) => +(o.c.approvedAt ?? o.c.firstSeenAt);
  return [...ops].sort((a, b) => {
    if (ordem === "remuneracao") return (b.salary ?? -1) - (a.salary ?? -1) || deadline(a, b);
    if (ordem === "publicacao") return added(b) - added(a) || deadline(a, b);
    if (ordem === "vagas") return (b.vacancies ?? -1) - (a.vacancies ?? -1) || deadline(a, b);
    if (a.c.featured !== b.c.featured && a.phase === b.phase) return a.c.featured ? -1 : 1;
    return deadline(a, b);
  });
}

/** Prioridade dos destaques: escolha da equipe, depois perfil do programa (titulação, Administração, docência, MG). */
export function profilePriority(o: Opportunity): number {
  let n = o.c.featured ? 100 : 0;
  if (o.title.minimum === "doutorado" || o.title.minimum === "mestrado") n += 12;
  if (o.admLevel === "compativel") n += 10;
  else if (o.admLevel === "possivel") n += 4;
  if (o.tags.includes("administracao") || o.tags.includes("administracao-publica")) n += 8;
  if (o.groups.includes("docencia")) n += 4;
  if (o.c.uf === "MG") n += 6;
  if (isNearVicosa(o.c.uf, o.c.municipality, o.p.location)) n += 6;
  if (o.vacancies) n += 2;
  return n;
}

/** Um destaque por edital, com o cargo mais próximo do perfil do programa. */
export function homeHighlights(ops: Opportunity[], limit = 5): { o: Opportunity; others: number }[] {
  const by = new Map<number, Opportunity[]>();
  for (const o of ops) if ((o.phase === "aberta" || o.phase === "em_breve") && o.c.confirmedOfficial) by.set(o.c.id, [...(by.get(o.c.id) ?? []), o]);
  return [...by.values()]
    .map((l) => ({ o: [...l].sort((a, b) => profilePriority(b) - profilePriority(a))[0], others: l.length - 1 }))
    .sort((a, b) => profilePriority(b.o) - profilePriority(a.o) || (a.o.c.registrationEnd ?? "9999").localeCompare(b.o.c.registrationEnd ?? "9999"))
    .slice(0, limit);
}
