/**
 * Importação de concursos por arquivo (JSON ou CSV).
 *
 * - JSON: { referencia, editais: [{ instituicao, edital, …, cargos: [{ codigo, cargo, requisitos, … }] }] }
 * - CSV: uma linha por cargo, com as colunas do edital repetidas (mesmos nomes de campo do JSON).
 *
 * Nada é inventado: campo ausente fica nulo. Registros existentes são preservados: o arquivo só preenche
 * lacunas e acrescenta cargos; valores diferentes dos já gravados viram alteração pendente de conferência.
 */
import { eq, ne } from "drizzle-orm";
import Papa from "papaparse";
import { db } from "@/db";
import { concursos, history, type ConcursoLink, type ConcursoPosition } from "@/db/schema";
import { isIsoDate } from "@/lib/dates";
import { fold, isHttpUrl, sha1, slugify } from "@/lib/text";
import { EDUCATION, EDUCATION_RANK, NATURES, REGIMES, UF_NAME } from "./catalog";
import { careersFor, classifyInstitution, sphereFor } from "./classify";
import { parseRequirement, relevanceTags } from "./compat";
import { immediateVacancies, sameEdital, sameInstitution, samePosition } from "./identity";

type Row = typeof concursos.$inferSelect;
type Insert = typeof concursos.$inferInsert;

export type ImportEdital = {
  key: string;
  institution: string;
  acronym: string | null;
  uf: string | null;
  municipality: string | null;
  sphere: string | null;
  institutionType: string;
  editalNumber: string | null;
  editalYear: number | null;
  nature: string;
  officialUrl: string | null;
  editalUrl: string | null;
  registrationUrl: string | null;
  registrationStart: string | null;
  registrationEnd: string | null;
  registrationEndTime: string | null;
  exemptionEnd: string | null;
  examDate: string | null;
  organizer: string | null;
  regime: string | null;
  note: string | null;
  benefits: string | null;
  titleBonusText: string | null;
  qualificationIncentive: string | null;
  stagesText: string | null;
  rectifications: ConcursoLink[];
  extended: boolean;
  positions: ConcursoPosition[];
  /** Sem edital: "previsto" ou "autorizado". Nunca aparece entre as inscrições. */
  stage: "edital_publicado" | "previsto" | "autorizado";
  authorizationText: string | null;
  title: string | null;
};

export type ParsedImport = { reference: string | null; editais: ImportEdital[]; errors: string[]; duplicates: number };

type Any = Record<string, unknown>;
const str = (v: unknown, max = 4000): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : null);
const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  const s = str(v)?.replace(/[R$\s]/g, "");
  if (!s) return null;
  const n = Number(/,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const int = (v: unknown) => {
  const n = num(v);
  return n != null && Number.isInteger(n) ? n : null;
};
const bool = (v: unknown): boolean | null => {
  if (typeof v === "boolean") return v;
  const s = fold(str(v) ?? "");
  return /^(sim|s|true|1)$/.test(s) ? true : /^(nao|n|false|0)$/.test(s) ? false : null;
};
const url = (v: unknown) => {
  const s = str(v, 1000);
  return s && isHttpUrl(s) ? s : null;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const SPHERE_OF: [RegExp, string][] = [
  [/municipal/, "municipal"],
  [/estadual|distrital/, "estadual"],
  [/internacional/, "internacional"],
  [/federal/, "federal"],
];

/** "Santa Luzia/MG" → município e UF; "Unidades do IFF/RJ" → só a UF (não é município). */
export function splitLocation(raw: string | null): { municipality: string | null; uf: string | null } {
  if (!raw) return { municipality: null, uf: null };
  if (UF_NAME[raw]) return { municipality: null, uf: raw };
  const m = /^(.*?)\s*[/–-]\s*([A-Z]{2})$/.exec(raw);
  const place = (m && UF_NAME[m[2]] ? m[1] : raw).trim();
  return { uf: m && UF_NAME[m[2]] ? m[2] : null, municipality: place && !/unidades|campi|campus|diversos|v[aá]ri[ao]s/i.test(place) ? place : null };
}

function readPosition(raw: Any, where: string, errors: string[]): ConcursoPosition | null {
  const title = str(raw.cargo, 300);
  if (!title) {
    errors.push(`${where}: cargo sem nome.`);
    return null;
  }
  const requiredDegree = str(raw.requisitos);
  const requiredTitle = str(raw.titulacao);
  const category = fold(str(raw.categoria) ?? "");
  const informed = str(raw.escolaridade);
  const req = parseRequirement([requiredDegree, requiredTitle].filter(Boolean).join(". "));
  const education = informed && EDUCATION[informed] ? informed : req.minEducation;
  const reserveCount = int(raw.crQuantificado);
  const onlyReserve = bool(raw.somenteCR) === true;
  const vacancies = int(raw.vagasImediatas);
  if (str(raw.vagasImediatas) && vacancies == null) errors.push(`${where}: vagas imediatas inválidas ("${String(raw.vagasImediatas)}").`);
  if (onlyReserve && vacancies) errors.push(`${where}: marcado como somente cadastro de reserva, mas com ${vacancies} vaga(s) imediata(s).`);
  const note = str(raw.observacao);
  const rank = EDUCATION_RANK[education ?? ""] ?? 0;
  const out: ConcursoPosition = {
    title,
    code: str(raw.codigo, 40),
    career: /docencia|magisterio/.test(category) || /^professor/i.test(title) ? "docente" : rank && rank <= 3 ? "nivel_medio" : "tecnico_administrativo",
    education,
    requiredDegree,
    requiredTitle,
    area: str(raw.area, 300),
    vacancies: vacancies ?? (onlyReserve ? 0 : null),
    reserve: onlyReserve || reserveCount ? true : bool(raw.cadastroReserva) ?? (/cadastro de reserva/i.test(note ?? "") ? true : null),
    reserveCount,
    salaryBase: num(raw.vencimentoBase),
    titleBonus: str(raw.remuneracaoTitulacao, 600),
    weeklyHours: int(raw.horasSemanais),
    exclusiveDedication: bool(raw.dedicacaoExclusiva) ?? (/dedica[cç][aã]o exclusiva/i.test(note ?? "") ? true : null),
    location: str(raw.localidade, 300),
    fee: num(raw.taxa),
    note,
    requirementsPage: int(raw.paginaEdital),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null)) as ConcursoPosition;
}

function readEdital(raw: Any, i: number, errors: string[]): { e: ImportEdital; repeated: number } | null {
  const institution = str(raw.instituicao, 300);
  const where = `Edital ${i + 1}${institution ? ` (${institution})` : ""}`;
  if (!institution) {
    errors.push(`${where}: instituição ausente.`);
    return null;
  }
  const date = (k: string) => {
    const v = str(raw[k]);
    if (!v) return null;
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
    const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : v;
    if (isIsoDate(iso)) return iso;
    errors.push(`${where}: data inválida em "${k}" (${v}).`);
    return null;
  };
  const positions: ConcursoPosition[] = [];
  let repeated = 0;
  for (const [j, c] of (Array.isArray(raw.cargos) ? (raw.cargos as Any[]) : []).entries()) {
    const p = readPosition(c ?? {}, `${where}, cargo ${j + 1}`, errors);
    if (!p) continue;
    if (positions.some((x) => samePosition(x, p))) repeated++;
    else positions.push(p);
  }
  const situation = fold(str(raw.situacao) ?? "");
  const stage = situation === "previsto" || situation === "autorizado" ? situation : "edital_publicado";
  if (!positions.length && stage === "edital_publicado") errors.push(`${where}: nenhum cargo válido.`);
  const start = date("inicio");
  const end = date("fim");
  if (start && end && start > end) errors.push(`${where}: o início das inscrições é posterior ao fim.`);

  const number = /(\d+)\s*\/\s*(\d{4})/.exec(str(raw.edital) ?? "");
  const type = classifyInstitution(institution);
  const sphere = fold(str(raw.esfera) ?? "");
  const time = str(raw.horaFim);
  const nature = str(raw.tipo);
  const regime = str(raw.vinculo);
  const note = str(raw.nota);
  return {
    repeated,
    e: {
      key: str(raw.id, 120) ?? slugify(`${institution} ${str(raw.edital) ?? i}`, 100),
      institution,
      acronym: str(raw.sigla, 40),
      ...splitLocation(str(raw.local)),
      sphere: SPHERE_OF.find(([re]) => re.test(sphere))?.[1] ?? sphereFor(type, institution),
      institutionType: type,
      editalNumber: number?.[1] ?? str(raw.edital, 40),
      editalYear: number ? Number(number[2]) : null,
      nature: nature && NATURES[nature] ? nature : "concurso_publico",
      officialUrl: url(raw.pagina),
      editalUrl: url(raw.fonte),
      registrationUrl: url(raw.linkInscricao),
      registrationStart: start,
      registrationEnd: end,
      registrationEndTime: time && /^\d{2}:\d{2}$/.test(time) ? time : null,
      exemptionEnd: date("fimIsencao"),
      examDate: date("provaPrevista"),
      organizer: str(raw.banca, 200),
      regime: regime && REGIMES[regime] ? regime : /\bCLT\b|celetista/i.test(note ?? "") ? "celetista" : null,
      note,
      benefits: str(raw.beneficios),
      titleBonusText: str(raw.retribuicaoTitulacao),
      qualificationIncentive: str(raw.incentivoQualificacao),
      stagesText: str(raw.etapas),
      rectifications: (Array.isArray(raw.retificacoes) ? (raw.retificacoes as Any[]) : []).flatMap((r) => {
        const u = url(r.url);
        const d = str(r.data);
        return u ? [{ label: str(r.rotulo, 160) ?? "Retificação", url: u, date: isIsoDate(d) ? d : null }] : [];
      }),
      extended: bool(raw.prorrogado) === true,
      positions,
      stage,
      authorizationText: str(raw.autorizacao, 600),
      title: str(raw.titulo, 300),
    },
  };
}

const CARGO_COLUMNS = ["codigo", "cargo", "requisitos", "titulacao", "escolaridade", "area", "vagasImediatas", "somenteCR", "crQuantificado", "cadastroReserva", "vencimentoBase", "remuneracaoTitulacao", "taxa", "categoria", "horasSemanais", "dedicacaoExclusiva", "localidade", "observacao"];
export const CSV_COLUMNS = ["instituicao", "sigla", "local", "esfera", "edital", "tipo", "pagina", "fonte", "linkInscricao", "inicio", "fim", "horaFim", "fimIsencao", "provaPrevista", "banca", "vinculo", "beneficios", "nota", ...CARGO_COLUMNS];

const identOf = (e: ImportEdital) => ({ institution: e.institution, institutionAcronym: e.acronym, editalNumber: e.editalNumber, editalYear: e.editalYear, uf: e.uf });

export function parseImport(text: string, filename = ""): ParsedImport {
  const errors: string[] = [];
  const fail = (m: string): ParsedImport => ({ reference: null, editais: [], errors: [m], duplicates: 0 });
  const clean = text.replace(/^\ufeff/, "").trim();
  if (!clean) return fail("Arquivo vazio.");
  let raws: Any[] = [];
  let reference: string | null = null;
  if (/\.json$/i.test(filename) || /^[[{]/.test(clean)) {
    try {
      const j = JSON.parse(clean) as Any | Any[];
      raws = Array.isArray(j) ? j : Array.isArray(j.editais) ? (j.editais as Any[]) : [];
      if (!Array.isArray(j)) reference = str(j.referencia);
    } catch (err) {
      return fail(`JSON inválido: ${(err as Error).message}`);
    }
    if (!raws.length) return fail('O JSON precisa ter a lista "editais".');
  } else {
    const csv = Papa.parse<Record<string, string>>(clean, { header: true, skipEmptyLines: "greedy", transformHeader: (h) => CSV_COLUMNS.find((c) => fold(c) === fold(h.trim())) ?? h.trim() });
    const missing = ["instituicao", "edital", "cargo"].filter((c) => !csv.meta.fields?.includes(c));
    if (missing.length) return fail(`Colunas obrigatórias ausentes no CSV: ${missing.join(", ")}.`);
    for (const e of csv.errors.slice(0, 5)) errors.push(`CSV, linha ${(e.row ?? 0) + 2}: ${e.message}`);
    const groups = new Map<string, Any>();
    for (const r of csv.data) {
      const k = fold(`${r.instituicao}|${r.edital}`);
      const g: Any = groups.get(k) ?? { ...r, cargos: [] };
      (g.cargos as Any[]).push(Object.fromEntries(CARGO_COLUMNS.map((c) => [c, r[c]])));
      groups.set(k, g);
    }
    raws = [...groups.values()];
  }
  let duplicates = 0;
  const editais: ImportEdital[] = [];
  for (const [i, r] of raws.slice(0, 500).entries()) {
    const x = readEdital(r && typeof r === "object" ? r : {}, i, errors);
    if (!x) continue;
    duplicates += x.repeated;
    // O mesmo edital repetido no arquivo é reunido em um só registro
    const twin = editais.find((e) => sameEdital(identOf(e), identOf(x.e)));
    if (!twin) {
      editais.push(x.e);
      continue;
    }
    for (const p of x.e.positions) {
      if (twin.positions.some((y) => samePosition(y, p))) duplicates++;
      else twin.positions.push(p);
    }
  }
  return { reference, editais, errors, duplicates };
}

/** Editais, cargos e vagas imediatas de um conjunto (cada cargo conta uma vez; cadastro de reserva fica de fora). */
export function importTotals(editais: ImportEdital[]) {
  return {
    editais: editais.length,
    cargos: editais.reduce((s, e) => s + e.positions.length, 0),
    vagasImediatas: editais.reduce((s, e) => s + (immediateVacancies({ positions: e.positions, vacancies: null }) ?? 0), 0),
  };
}

function selectionTitle(e: Pick<ImportEdital, "nature" | "positions" | "title">) {
  if (e.title) return e.title;
  const n = e.positions.length - 1;
  return `${e.positions[0]?.title ?? NATURES[e.nature]}${n > 0 ? (n === 1 ? " e mais 1 cargo" : ` e mais ${n} cargos`) : ""}`.slice(0, 300);
}

function derived(ps: ConcursoPosition[], vacancies: number | null) {
  const nums = (k: "salaryBase" | "weeklyHours" | "fee") => [...new Set(ps.map((p) => p[k]).filter((x): x is number => x != null))].sort((a, b) => a - b);
  const brl = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
  const sal = nums("salaryBase");
  const hours = nums("weeklyHours");
  const fees = nums("fee");
  const edu = ps.map((p) => p.education).filter((x): x is string => !!x).sort((a, b) => (EDUCATION_RANK[a] ?? 9) - (EDUCATION_RANK[b] ?? 9));
  return {
    vacancies: immediateVacancies({ positions: ps, vacancies }),
    reserveList: ps.some((p) => p.reserve) ? true : null,
    minEducation: edu[0] ?? null,
    salaryMin: sal[0] ?? null,
    salaryMax: sal[sal.length - 1] ?? null,
    weeklyHours: hours.length === 1 ? hours[0] : null,
    feeText: !fees.length ? null : fees.length > 1 ? `${brl(fees[0])} a ${brl(fees[fees.length - 1])}, conforme o cargo` : fees[0] === 0 ? "Gratuita" : brl(fees[0]),
  };
}

export type ImportConflict = { field: string; current: unknown; incoming: unknown };

/** Datas em que uma divergência precisa de conferência humana (as demais diferenças de texto são ignoradas). */
const CRITICAL = new Set<string>(["registrationStart", "registrationEnd", "exemptionEnd", "examDate", "registrationEndTime"]);

/** Compara um edital do arquivo com o registro existente: só preenche lacunas e acrescenta cargos. */
function merge(e: ImportEdital, ex: Row) {
  const locked = new Set(ex.lockedFields ?? []);
  const patch: Partial<Insert> = {};
  const filled: string[] = [];
  const conflicts: ImportConflict[] = [];
  const fields: Partial<Insert> = {
    institutionAcronym: e.acronym,
    uf: e.uf,
    municipality: e.municipality,
    sphere: e.sphere,
    editalNumber: e.editalNumber,
    editalYear: e.editalYear,
    officialUrl: e.officialUrl,
    editalUrl: e.editalUrl,
    registrationUrl: e.registrationUrl,
    registrationStart: e.registrationStart,
    registrationEnd: e.registrationEnd,
    registrationEndTime: e.registrationEndTime,
    exemptionEnd: e.exemptionEnd,
    examDate: e.examDate,
    organizer: e.organizer,
    regime: e.regime,
    benefits: e.benefits,
    titleBonusText: e.titleBonusText,
    qualificationIncentive: e.qualificationIncentive,
    stagesText: e.stagesText,
    authorizationText: e.authorizationText,
  };
  for (const [k, v] of Object.entries(fields)) {
    const cur = (ex as Any)[k];
    if (v == null || same(cur, v)) continue;
    if ((cur == null || cur === "") && !locked.has(k)) {
      (patch as Any)[k] = v;
      filled.push(k);
    } else if (CRITICAL.has(k)) conflicts.push({ field: k, current: cur, incoming: v });
  }

  const list = (ex.positions ?? []).map((p) => ({ ...p }));
  const newPositions: string[] = [];
  let touched = false;
  if (!locked.has("positions"))
    for (const p of e.positions) {
      const cur = list.find((x) => samePosition(x, p));
      if (!cur) {
        list.push(p);
        newPositions.push(p.title);
        touched = true;
        continue;
      }
      for (const [k, v] of Object.entries(p)) {
        const have = (cur as Any)[k];
        if (v == null || same(have, v)) continue;
        if (have == null || have === "") {
          (cur as Any)[k] = v;
          filled.push(`${p.title}: ${k}`);
          touched = true;
        } else if (["vacancies", "salaryBase", "fee"].includes(k)) conflicts.push({ field: `cargo ${p.code ?? p.title}: ${k}`, current: have, incoming: v });
      }
    }
  if (touched) {
    const d = derived(list, ex.vacancies) as Any;
    patch.positions = list;
    patch.tags = [...new Set([...(ex.tags ?? []), ...relevanceTags({ positions: list, requirementsText: null, minEducation: null })])];
    patch.careers = [...new Set([...(ex.careers ?? []).filter((c) => c !== "outro"), ...list.map((p) => p.career).filter((x): x is string => !!x)])];
    for (const [k, v] of Object.entries(d)) if (!locked.has(k) && v != null) (patch as Any)[k] = v;
  }
  const known = new Set((ex.rectifications ?? []).map((r) => r.url));
  const fresh = e.rectifications.filter((r) => !known.has(r.url));
  if (fresh.length) {
    patch.rectifications = [...(ex.rectifications ?? []), ...fresh];
    filled.push(fresh.length === 1 ? "1 retificação" : `${fresh.length} retificações`);
  }
  if (e.extended && !ex.extended) {
    patch.extended = true;
    filled.push("prorrogação");
  }
  const freshConflicts = conflicts.filter((c) => !same(ex.pendingChanges?.[c.field]?.new, c.incoming));
  return { patch, filled, conflicts, freshConflicts, newPositions };
}

const bare = (u: string | null | undefined) => (u ?? "").replace(/\/$/, "");

function findExisting(e: ImportEdital, rows: Row[]): Row | null {
  const id = identOf(e);
  return (
    rows.find((r) => r.evidence?.importKey === e.key) ??
    rows.find((r) => sameEdital(id, r)) ??
    // Mesma página oficial, desde que os números de edital não se contradigam (uma página pode reunir vários editais)
    rows.find((r) => !!e.officialUrl && bare(r.officialUrl) === bare(e.officialUrl) && (!e.editalNumber || !r.editalNumber)) ??
    // Registro automático ainda sem número de edital: mesma instituição e mesmo fim de inscrições
    rows.find((r) => !r.editalNumber && !!e.registrationEnd && r.registrationEnd === e.registrationEnd && sameInstitution(id, r)) ??
    null
  );
}

export type PlanItem = {
  key: string;
  label: string;
  action: "criar" | "atualizar" | "sem_mudanca";
  existingId: number | null;
  newPositions: string[];
  filled: string[];
  conflicts: ImportConflict[];
  positions: number;
  vacancies: number | null;
};

/** Prévia: o que seria criado, completado ou deixado como está, sem gravar nada. */
export async function planImport(parsed: ParsedImport): Promise<PlanItem[]> {
  const rows = await db.select().from(concursos).where(ne(concursos.status, "descartado"));
  return parsed.editais.map((e) => {
    const ex = findExisting(e, rows);
    const base = {
      key: e.key,
      label: `${e.institution}, edital ${e.editalNumber ? `${e.editalNumber}${e.editalYear ? `/${e.editalYear}` : ""}` : "sem número"}`,
      positions: e.positions.length,
      vacancies: immediateVacancies({ positions: e.positions, vacancies: null }),
      existingId: ex?.id ?? null,
    };
    if (!ex) return { ...base, action: "criar", newPositions: e.positions.map((p) => p.title), filled: [], conflicts: [] };
    const m = merge(e, ex);
    return { ...base, action: Object.keys(m.patch).length || m.freshConflicts.length ? "atualizar" : "sem_mudanca", newPositions: m.newPositions, filled: m.filled, conflicts: m.conflicts };
  });
}

export type ImportOptions = {
  /** Origem registrada no histórico (nome do arquivo). */
  origin: string;
  userId?: number | null;
  /** Dados já conferidos na fonte oficial: publica. Sem isso, entra para conferência no painel. */
  publish?: boolean;
  now?: Date;
};

/** Grava a importação em uma transação. Repetir o mesmo arquivo não cria nem altera registros. */
export async function applyImport(parsed: ParsedImport, opts: ImportOptions) {
  const now = opts.now ?? new Date();
  const userId = opts.userId ?? null;
  const note = `Importação: ${opts.origin}`;
  const out = { created: 0, updated: 0, unchanged: 0, positionsAdded: 0, conflicts: 0, ids: [] as number[] };
  await db.transaction(async (tx) => {
    const rows = await tx.select().from(concursos).where(ne(concursos.status, "descartado"));
    for (const e of parsed.editais) {
      const ex = findExisting(e, rows);
      if (!ex) {
        const fingerprint = sha1(`import:${e.key}`);
        const title = selectionTitle(e);
        const careers = [...new Set(e.positions.map((p) => p.career).filter((x): x is string => !!x))];
        const [row] = await tx
          .insert(concursos)
          .values({
            slug: `${slugify(`${e.acronym ?? e.institution} edital ${e.editalNumber ?? ""} ${e.editalYear ?? ""}`, 80)}-${fingerprint.slice(0, 6)}`,
            fingerprint,
            title,
            institution: e.institution,
            institutionAcronym: e.acronym,
            institutionType: e.institutionType,
            sphere: e.sphere,
            editalNumber: e.editalNumber,
            editalYear: e.editalYear,
            nature: e.nature,
            careers: careers.length ? careers : careersFor(e.nature, e.positions, title),
            tags: relevanceTags({ positions: e.positions, requirementsText: null, minEducation: null }),
            stage: e.stage,
            authorizationText: e.authorizationText,
            status: opts.publish ? "publicado" : "pendente_revisao",
            uf: e.uf,
            municipality: e.municipality,
            organizer: e.organizer,
            positions: e.positions,
            ...derived(e.positions, null),
            exclusiveDedication: e.positions.length > 0 && e.positions.every((p) => p.exclusiveDedication) ? true : null,
            regime: e.regime,
            benefits: e.benefits,
            titleBonusText: e.titleBonusText,
            qualificationIncentive: e.qualificationIncentive,
            stagesText: e.stagesText,
            summary: e.note,
            officialUrl: e.officialUrl,
            editalUrl: e.editalUrl,
            registrationUrl: e.registrationUrl,
            registrationStart: e.registrationStart,
            registrationEnd: e.registrationEnd,
            registrationEndTime: e.registrationEndTime,
            exemptionEnd: e.exemptionEnd,
            examDate: e.examDate,
            rectifications: e.rectifications,
            extended: e.extended,
            evidence: { sourceUrl: e.officialUrl ?? e.editalUrl, pdfUrl: e.editalUrl, fetchedAt: now.toISOString(), discoveredAt: opts.origin, importKey: e.key, fields: {} },
            confirmedOfficial: !!opts.publish,
            reviewReasons: opts.publish ? [] : ["Importado de arquivo: confira no edital oficial antes de publicar"],
            lastVerifiedAt: opts.publish ? now : null,
            approvedBy: opts.publish ? userId : null,
            approvedAt: opts.publish ? now : null,
          })
          .returning();
        rows.push(row);
        out.ids.push(row.id);
        out.created++;
        out.positionsAdded += e.positions.length;
        await tx.insert(history).values({ entity: "concurso", entityId: row.id, changeType: "criada", newValue: { origem: opts.origin, cargos: e.positions.length } as never, userId, note });
        continue;
      }
      out.ids.push(ex.id);
      const m = merge(e, ex);
      const publishNow = !!opts.publish && ex.status === "pendente_revisao" && !m.conflicts.length;
      if (!Object.keys(m.patch).length && !m.freshConflicts.length && !publishNow) {
        out.unchanged++;
        continue;
      }
      const pending = { ...(ex.pendingChanges ?? {}) };
      for (const c of m.freshConflicts) pending[c.field] = { old: c.current, new: c.incoming, snippet: note, at: now.toISOString() };
      const patch: Partial<Insert> = { ...m.patch, pendingChanges: pending, updatedAt: now, lastChangedAt: now, evidence: { ...ex.evidence, importKey: ex.evidence?.importKey ?? e.key } };
      if (m.freshConflicts.length) patch.reviewReasons = [...new Set([...(ex.reviewReasons ?? []), "O arquivo importado traz valores diferentes dos gravados"])];
      if (publishNow) {
        const positions = m.patch.positions ?? ex.positions;
        Object.assign(patch, { status: "publicado", institution: e.institution, title: selectionTitle({ title: e.title, nature: e.nature, positions }), summary: e.note ?? ex.summary, confirmedOfficial: true, approvedBy: userId, approvedAt: now, reviewReasons: [] });
      }
      if (opts.publish && !m.conflicts.length) patch.lastVerifiedAt = now;
      const [row] = await tx.update(concursos).set(patch).where(eq(concursos.id, ex.id)).returning();
      rows[rows.indexOf(ex)] = row;
      out.updated++;
      out.positionsAdded += m.newPositions.length;
      out.conflicts += m.freshConflicts.length;
      const changeType = publishNow ? "publicada" : Object.keys(m.patch).length ? "conteudo_alterado" : "alteracao_detectada";
      await tx.insert(history).values({ entity: "concurso", entityId: ex.id, changeType, newValue: { preenchidos: m.filled, cargos: m.newPositions, divergencias: m.freshConflicts } as never, userId, note });
    }
  });
  return out;
}
