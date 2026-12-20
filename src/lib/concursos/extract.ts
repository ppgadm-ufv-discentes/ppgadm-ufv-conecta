/**
 * Extração de dados de editais de concursos e processos seletivos (texto de páginas HTML ou de PDFs,
 * página a página). Cada dado extraído guarda o trecho do edital e o número da página como evidência.
 * Nada é inferido: o que não está no texto fica vazio ("Não informado" na interface).
 */
import type { ConcursoDate, ConcursoEvidence, ConcursoPosition, TitleRule } from "@/db/schema";
import { findDateSpans, findDates, foldSameLength } from "@/lib/monitor/dates-extract";
import { EDUCATION_RANK, ORGANIZERS, UFS } from "./catalog";

export type PagedText = { pages: string[]; pdf: boolean };

export type ExtractedConcurso = {
  editalNumber: string | null;
  editalYear: number | null;
  vacancies: number | null;
  reserveList: boolean | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryText: string | null;
  titleBonusText: string | null;
  qualificationIncentive: string | null;
  benefits: string | null;
  feeText: string | null;
  exemptionEnd: string | null;
  registrationStart: string | null;
  registrationEnd: string | null;
  examDate: string | null;
  otherDates: ConcursoDate[];
  weeklyHours: number | null;
  exclusiveDedication: boolean | null;
  regime: string | null;
  organizer: string | null;
  uf: string | null;
  municipality: string | null;
  quotas: string | null;
  examModality: string | null;
  stagesText: string | null;
  syllabus: string | null;
  titlesCriteria: string | null;
  titleRules: TitleRule[];
  requiredDocuments: string[];
  experienceRequired: string | null;
  requirementsText: string | null;
  positions: ConcursoPosition[];
  minEducation: string | null;
  stageSignal: "suspenso" | "cancelado" | "autorizado" | "previsto" | null;
  prorrogacao: boolean;
  evidence: Record<string, ConcursoEvidence>;
};

type Hit = { page: number | null; index: number; text: string; match: RegExpExecArray };

const MAX_SNIPPET = 320;

function fold(s: string) {
  return foldSameLength(s);
}

function clean(s: string) {
  return s.replace(/\s+/g, " ").trim();
}

function snippetAt(text: string, index: number, len = MAX_SNIPPET) {
  const start = Math.max(0, text.lastIndexOf(" ", Math.max(0, index - 60)));
  return clean(text.slice(start, start + len));
}

/** Procura uma expressão nas páginas (texto dobrado), devolvendo a primeira ocorrência com a página. */
function find(doc: PagedText, re: RegExp): Hit | null {
  for (let i = 0; i < doc.pages.length; i++) {
    const t = fold(doc.pages[i]);
    re.lastIndex = 0;
    const m = re.exec(t);
    if (m) return { page: doc.pdf ? i + 1 : null, index: m.index, text: doc.pages[i], match: m };
  }
  return null;
}

function findAll(doc: PagedText, re: RegExp, limit = 50): Hit[] {
  const out: Hit[] = [];
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  for (let i = 0; i < doc.pages.length && out.length < limit; i++) {
    const t = fold(doc.pages[i]);
    for (const m of t.matchAll(g)) {
      out.push({ page: doc.pdf ? i + 1 : null, index: m.index!, text: doc.pages[i], match: m as unknown as RegExpExecArray });
      if (out.length >= limit) break;
    }
  }
  return out;
}

const ev = (h: Hit, len?: number): ConcursoEvidence => ({ snippet: snippetAt(h.text, h.index, len), page: h.page });

export function parseMoney(raw: string): number | null {
  const s = raw.replace(/[^\d.,]/g, "");
  if (!s) return null;
  const normalized = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : /\.\d{3}$/.test(s) ? s.replace(/\./g, "") : s;
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

const MONEY_RE = /r\$\s*([\d.]{1,9},\d{2}|[\d.]{1,9})/g;

/** Datas do trecho que começa na ocorrência (até o fim da frase). */
function datesAfter(h: Hit, span = 260) {
  const slice = h.text.slice(h.index, h.index + span);
  const end = slice.search(/\.\s+[A-ZÀ-Ú0-9]|\n\n/);
  return findDates(end > 20 ? slice.slice(0, end) : slice);
}

const CARGO_PATTERNS: { re: RegExp; title: string; career: string; education: string | null }[] = [
  { re: /professor (do |da carreira de |da carreira do )?magisterio superior/, title: "Professor do Magistério Superior", career: "docente", education: null },
  { re: /professor (do |da carreira de |da carreira do )?(ensino basico,? tecnico e tecnologico|ebtt)/, title: "Professor do Ensino Básico, Técnico e Tecnológico (EBTT)", career: "docente", education: null },
  { re: /professor substituto/, title: "Professor Substituto", career: "docente", education: null },
  { re: /professor visitante/, title: "Professor Visitante", career: "docente", education: null },
  { re: /\badministrador hospitalar\b/, title: "Administrador Hospitalar", career: "tecnico_administrativo", education: "superior" },
  { re: /\badministrador\b(?! hospitalar| de (banco|rede|sistemas|dados))/, title: "Administrador", career: "tecnico_administrativo", education: "superior" },
  { re: /assistente em administracao/, title: "Assistente em Administração", career: "nivel_medio", education: "medio" },
  { re: /auxiliar em administracao/, title: "Auxiliar em Administração", career: "nivel_medio", education: "fundamental" },
  { re: /tecnico em assuntos educacionais/, title: "Técnico em Assuntos Educacionais", career: "tecnico_administrativo", education: "superior" },
  { re: /analista administrativo/, title: "Analista Administrativo", career: "tecnico_administrativo", education: "superior" },
  { re: /gestor publico|especialista em politicas publicas e gestao governamental/, title: "Gestor Público / EPPGG", career: "tecnico_administrativo", education: "superior" },
  { re: /analista de planejamento( e orcamento)?/, title: "Analista de Planejamento e Orçamento", career: "tecnico_administrativo", education: "superior" },
  { re: /analista de projetos/, title: "Analista de Projetos", career: "tecnico_administrativo", education: "superior" },
  { re: /agente administrativo/, title: "Agente Administrativo", career: "nivel_medio", education: "medio" },
  { re: /auxiliar administrativo/, title: "Auxiliar Administrativo", career: "nivel_medio", education: "medio" },
  { re: /tecnico administrativo(?! em educacao)/, title: "Técnico Administrativo", career: "nivel_medio", education: "medio" },
  { re: /pos-?doutorado|estagio pos-doutoral|bolsa de pos-doc/, title: "Pós-doutorado", career: "pesquisa", education: "doutorado" },
];

/** Cargos reconhecidos no texto, com o trecho de requisitos mais próximo. */
function detectPositions(doc: PagedText, title: string): ConcursoPosition[] {
  const out: ConcursoPosition[] = [];
  const ftitle = fold(title);
  for (const c of CARGO_PATTERNS) {
    // Aceita a menção quando está no título ou num contexto de cargo/vaga (evita citações incidentais)
    const h = findAll(doc, c.re, 40).find((x) => {
      const t = fold(x.text);
      const before = t.slice(Math.max(0, x.index - 120), x.index);
      const after = t.slice(x.index, x.index + 220);
      return /\b(cargos?|vagas?|funcao|classe|carreira|area|denominacao)\b/.test(before) || /\bvagas?\b|nivel de classificacao|classe [a-e]\b|requisitos?/.test(after);
    }) ?? (c.re.test(ftitle) ? find(doc, c.re) : null);
    if (!h) continue;
    if (out.some((o) => o.title === c.title)) continue;
    // Requisitos próximos à menção do cargo (mesma página, até ~900 caracteres adiante).
    const window = fold(h.text.slice(h.index, h.index + 900));
    const req = /(requisitos?|escolaridade|formacao exigida|habilitacao|titulacao exigida|exigencias?)[^:]{0,40}:?/.exec(window);
    let requiredDegree: string | null = null;
    if (req) requiredDegree = clean(h.text.slice(h.index + req.index, h.index + req.index + 280));
    else {
      const grad = /(graduacao|bacharelado|curso superior|doutorado|mestrado|ensino medio|nivel medio)[^.;]{0,200}/.exec(window);
      if (grad) requiredDegree = clean(h.text.slice(h.index + grad.index, h.index + grad.index + grad[0].length));
    }
    const area = /area(?: de conhecimento| de concentracao)?:\s*([^\n.;]{3,120})/.exec(window);
    const vac = /(\d{1,4})\s*(?:\(\w+\)\s*)?vagas?/.exec(window.slice(0, 400));
    const money = /r\$\s*([\d.]{1,9},\d{2})/.exec(window);
    out.push({
      title: c.title,
      career: c.career,
      education: c.education,
      requiredDegree,
      area: area ? clean(h.text.slice(h.index + area.index + area[0].indexOf(area[1]), h.index + area.index + area[0].length)) : null,
      vacancies: vac ? Number(vac[1]) : null,
      salaryBase: money ? parseMoney(money[1]) : null,
      requirementsPage: h.page,
    });
  }
  return out;
}

/** Seção do edital iniciada por um título (até o próximo título numerado), limitada em tamanho. */
function section(doc: PagedText, re: RegExp, max = 3000): { text: string; page: number | null } | null {
  const h = findAll(doc, re, 60).find((x) => {
    const lineStart = x.text.lastIndexOf("\n", x.index) + 1;
    const prefix = fold(x.text.slice(lineStart, x.index)).trim();
    return /^((anexo|capitulo|secao) [ivxlc\d]+[ .:–-]*|[\d.]{1,8}\s*[-–.)]?\s*(d[aeo]s?\s+)?|[ivxlc]{1,5}\s*[-–.)]\s*(d[aeo]s?\s+)?|d[aeo]s?)?$/.test(prefix);
  });
  if (!h) return null;
  const pageIdx = h.page ? h.page - 1 : 0;
  const joined = doc.pages.slice(pageIdx, pageIdx + 3).join("\n");
  const offset = doc.pdf ? h.index : h.index;
  const text = joined.slice(offset, offset + max);
  return { text: text.trim(), page: h.page };
}

export function extractConcurso(input: PagedText, title = ""): ExtractedConcurso {
  // PDFs recortados do Diário Oficial trazem atos de outros órgãos antes do edital: começa no título "EDITAL Nº".
  let doc = input;
  if (input.pdf && input.pages.length) {
    const i = input.pages[0].search(/EDITAL\s+(N[º°o.]|NORMATIVO|DE ABERTURA|\d)/);
    if (i > 800) doc = { ...input, pages: [input.pages[0].slice(i), ...input.pages.slice(1)] };
    // ... e termina onde começa outro ato com título "EDITAL Nº" (outro edital publicado na mesma página do DOU)
    const pages = [...doc.pages];
    for (let p = 0; p < pages.length; p++) {
      const re = /EDITAL\s+N[º°o.]\s*\d/g;
      const hits = [...pages[p].matchAll(re)].filter((m) => !(p === 0 && m.index! < 40));
      if (hits.length) {
        pages[p] = pages[p].slice(0, hits[0].index);
        doc = { ...doc, pages: pages.slice(0, p + 1) };
        break;
      }
    }
  }
  const evidence: Record<string, ConcursoEvidence> = {};
  const all = fold(`${title}\n${doc.pages.join("\n")}`);
  const r: ExtractedConcurso = {
    editalNumber: null, editalYear: null, vacancies: null, reserveList: null, salaryMin: null, salaryMax: null, salaryText: null,
    titleBonusText: null, qualificationIncentive: null, benefits: null, feeText: null, exemptionEnd: null, registrationStart: null,
    registrationEnd: null, examDate: null, otherDates: [], weeklyHours: null, exclusiveDedication: null, regime: null, organizer: null,
    uf: null, municipality: null, quotas: null, examModality: null, stagesText: null, syllabus: null, titlesCriteria: null, titleRules: [],
    requiredDocuments: [], experienceRequired: null, requirementsText: null, positions: [], minEducation: null, stageSignal: null,
    prorrogacao: false, evidence,
  };

  // Número e ano do edital
  const titleNum = /edital\s*(?:[–:-]\s*)?(?:interno\s*|normativo\s*|de abertura\s*|complementar\s*|de selecao\s*|(?:progep|prograd|dgp|segep|prorh|proad|gr|reitoria)\s*)?(?:n[ºo°.]*\s*|numero\s*)?(\d{1,4})(?:\s*[/-]\s*|,? de \d{1,2}(?:º|o)? de [a-z]+ de )(20\d{2})/.exec(fold(title));
  const num = titleNum ? null : find(doc, /edital\s*(?:[–:-]\s*)?(?:interno\s*|normativo\s*|de abertura\s*|complementar\s*|de selecao\s*|(?:progep|prograd|dgp|segep|prorh|proad|gr|reitoria)\s*)?(?:n[ºo°.]*\s*|numero\s*)?(\d{1,4})(?:\s*[/-]\s*|,? de \d{1,2}(?:º|o)? de [a-z]+ de )(20\d{2})/);
  const yearFirst = /^\s*(20\d{2})\/(\d{1,4})\b/.exec(title); // "2026/34 - Professor Substituto"
  const nm = yearFirst ? [yearFirst[0], yearFirst[2], yearFirst[1]] : (titleNum ?? num?.match);
  if (nm) {
    r.editalNumber = nm[1].replace(/^0+(?=\d)/, "");
    r.editalYear = Number(nm[2]);
    evidence.edital = num && !yearFirst ? ev(num, 160) : { snippet: clean(title), page: null };
  }

  // Vagas: "total de N vagas" tem prioridade; senão, a maior menção plausível.
  const total = find(doc, /\(\s*(\d{1,5})\s*imediatas?\b|total de\s*(\d{1,5})\s*(?:\(\s*[a-z ]+\)\s*)?vagas|total de vagas\W{0,6}(\d{1,5})\b/);
  if (total) {
    r.vacancies = Number(total.match[1] ?? total.match[2] ?? total.match[3]);
    evidence.vagas = ev(total);
  } else {
    const hits = findAll(doc, /(\d{1,5})\s*(?:\(\s*[a-z ]+\)\s*)?vagas?\b/, 80).filter((h) => Number(h.match[1]) > 0 && Number(h.match[1]) < 20000)
      // "Edital 1/2026" seguido de "Vagas": o ano não é quantidade
      .filter((h) => !(/^20[2-4]\d$/.test(h.match[1]) && /\/\s*$/.test(fold(doc.pages.join("\n")).slice(Math.max(0, h.index - 3), h.index))));
    if (hits.length) {
      const best = hits.reduce((a, b) => (Number(b.match[1]) > Number(a.match[1]) ? b : a));
      r.vacancies = Number(best.match[1]);
      evidence.vagas = ev(best);
    }
  }
  const cr = find(doc, /cadastro de reserva|cadastro reserva/);
  if (cr) {
    r.reserveList = true;
    evidence.cadastroReserva = ev(cr, 200);
  }

  // Remuneração básica (vencimento/remuneração/salário/subsídio), separada de retribuição por titulação e benefícios.
  const salHits0 = findAll(doc, /(?:vencimento basico|remuneracao (?:inicial|basica|mensal)|salario (?:base|inicial)|subsidio|remuneracao)[^.]{0,160}?r\$\s*([\d.]{1,9},\d{2})/, 30);
  const salHits = salHits0.length ? salHits0 : findAll(doc, /(?:remuneracao inicial|vencimento basico|remuneracao)\*?\s+(?:total de vagas|vagas|carga horaria)?[\s\S]{0,700}?r\$\s*([\d.]{1,9},\d{2})/, 10);
  const tableLike = salHits.length > 0 && (!salHits0.length || /total de vagas|nivel de escolaridade|cargo/.test(salHits[0].match[0]));
  const rawValues = !tableLike ? salHits.map((h) => h.match[1]) : [...salHits.flatMap((h) => h.match[1]), ...[...salHits[0].text.slice(salHits[0].index, salHits[0].index + 1200).matchAll(/R\$\s*([\d.]{1,9},\d{2})/gi)].map((m) => m[1])];
  const values = rawValues.map((v) => parseMoney(v)).filter((v): v is number => !!v && v >= 500 && v < 100000);
  if (values.length) {
    r.salaryMin = Math.min(...values);
    r.salaryMax = Math.max(...values);
    r.salaryText = snippetAt(salHits[0].text, salHits[0].index, 260);
    evidence.remuneracao = ev(salHits[0], 260);
  }
  const rt = find(doc, /retribuicao por titulacao|\brt\b[^.]{0,30}titulacao/);
  if (rt) {
    r.titleBonusText = snippetAt(rt.text, rt.index, 300);
    evidence.retribuicaoTitulacao = ev(rt, 300);
  }
  const iq = find(doc, /incentivo a qualificacao/);
  if (iq) {
    r.qualificationIncentive = snippetAt(iq.text, iq.index, 280);
    evidence.incentivoQualificacao = ev(iq, 280);
  }
  const ben = find(doc, /(auxilio[- ]alimentacao|auxilio[- ]transporte|auxilio pre-escolar|beneficios?\b[^.]{0,40}(alimentacao|saude|transporte))/);
  if (ben) {
    r.benefits = snippetAt(ben.text, ben.index, 280);
    evidence.beneficios = ev(ben, 280);
  }

  // Taxa de inscrição
  const fee = find(doc, /(taxa|valor) de inscricao[^.]{0,120}?r\$\s*([\d.]{1,7},\d{2})/);
  if (fee) {
    r.feeText = `R$ ${fee.match[2]}`;
    evidence.taxa = ev(fee, 220);
  } else if (/isento de taxa|sem cobranca de taxa|nao havera cobranca de taxa|inscricao gratuita|inscricoes gratuitas/.test(all)) {
    const h = find(doc, /isento de taxa|sem cobranca de taxa|nao havera cobranca de taxa|inscricao gratuita|inscricoes gratuitas/)!;
    r.feeText = "Sem taxa de inscrição";
    evidence.taxa = ev(h, 200);
  }

  // Período de inscrições
  const insc = findAll(doc, /(periodo (de|das) inscric|inscricoes (serao|estarao|poderao ser) (realizadas|abertas|efetuadas)|inscricoes:|as inscricoes|periodo de inscricao|inscricoes (de|no periodo|entre|ate))/, 20);
  for (const h of insc) {
    const slice = h.text.slice(h.index, h.index + 260);
    const spans = findDateSpans(slice);
    const span = spans.find((s) => s.end) ?? null;
    if (span) {
      r.registrationStart = span.start;
      r.registrationEnd = span.end;
      evidence.inscricoes = ev(h, 260);
      break;
    }
    const ds = datesAfter(h);
    if (ds.length >= 2) {
      r.registrationStart = ds[0].iso;
      r.registrationEnd = ds[1].iso;
      evidence.inscricoes = ev(h, 260);
      break;
    }
    if (ds.length === 1 && /ate|encerra/.test(fold(slice))) {
      r.registrationEnd = ds[0].iso;
      evidence.inscricoes = ev(h, 260);
      break;
    }
  }
  if (r.registrationStart && r.registrationEnd && r.registrationEnd < r.registrationStart) r.registrationEnd = null;

  // Prorrogação de inscrições (nova data de encerramento)
  const pr = find(doc, /prorroga(cao|do|das|da|m)?[^.]{0,60}inscric|inscricoes[^.]{0,40}prorrogad/);
  if (pr) {
    const ds = datesAfter(pr, 300);
    if (ds.length) {
      const last = ds[ds.length - 1].iso;
      r.prorrogacao = true;
      if (!r.registrationEnd || last > r.registrationEnd) r.registrationEnd = last;
      evidence.prorrogacao = ev(pr, 280);
    }
  }

  // Isenção de taxa
  // "Resultado do pedido de isenção" e "divulgação dos locais de prova" têm datas próprias, que não são o prazo nem a prova
  const folded = doc.pages.map(fold);
  const about = (h: Hit) => (folded[(h.page ?? 1) - 1] ?? folded[0] ?? "").slice(Math.max(0, h.index - 70), h.index).split(/\d{2}\/\d{2}\/\d{4}/).pop()!;
  const isen = findAll(doc, /(pedido|solicitacao|requerimento)s? de isencao/, 10).find((h) => !/resultado|recurso|divulgacao|analise/.test(about(h))) ?? null;
  if (isen) {
    const ds = datesAfter(isen, 300);
    if (ds.length) {
      r.exemptionEnd = (ds[1] ?? ds[0]).iso;
      evidence.isencao = ev(isen, 280);
    }
  }

  // Data das provas
  const prova = findAll(doc, /(prova (objetiva|escrita|didatica|discursiva)|provas objetivas|aplicacao das provas|data (provavel|prevista) d[ae] (aplicacao d[ae] )?provas?)/, 20).filter((h) => !/divulgacao|\blocais\b|gabarito|recurso|resultado|convocacao/.test(about(h)));
  for (const h of prova) {
    const ds = datesAfter(h, 220);
    if (ds.length) {
      r.examDate = ds[0].iso;
      evidence.provas = ev(h, 240);
      break;
    }
  }

  // Outras etapas datadas (resultado, homologação)
  for (const [label, re] of [
    ["Resultado final", /resultado final[^.]{0,80}/],
    ["Homologação", /homologacao (do resultado|das inscricoes)[^.]{0,80}/],
    ["Prova de títulos", /(entrega|envio) dos titulos[^.]{0,80}/],
  ] as [string, RegExp][]) {
    const h = find(doc, re);
    if (!h) continue;
    const ds = datesAfter(h, 180);
    if (ds.length) r.otherDates.push({ label, date: ds[0].iso, page: h.page });
  }

  // Jornada e regime
  const hours = find(doc, /(\d{2})\s*(?:\([a-z ]+\)\s*)?horas semanais|regime de (\d{2}) horas|jornada (?:de trabalho )?de (\d{2}) horas|carga horaria (?:semanal )?(?:de )?(\d{2}) ?h/);
  if (hours) {
    const n = Number(hours.match[1] ?? hours.match[2] ?? hours.match[3] ?? hours.match[4]);
    if (n >= 4 && n <= 60) {
      r.weeklyHours = n;
      evidence.cargaHoraria = ev(hours, 200);
    }
  }
  const de = find(doc, /dedicacao exclusiva/);
  if (de && /dedicacao exclusiva/.test(fold(de.text.slice(de.index, de.index + 30)))) {
    r.exclusiveDedication = true;
    if (!r.weeklyHours) r.weeklyHours = 40;
    evidence.dedicacaoExclusiva = ev(de, 200);
  }
  if (/regime juridico unico|lei n?[ºo°.]* ?8\.112|estatutari/.test(all)) r.regime = "estatutario";
  else if (/consolidacao das leis do trabalho|\bclt\b|celetista/.test(all)) r.regime = "celetista";
  else if (/contratacao temporaria|contrato temporario|lei n?[ºo°.]* ?8\.745|tempo determinado/.test(all)) r.regime = "temporario";
  else if (/\bbolsa\b/.test(fold(title))) r.regime = "bolsa";

  // Banca
  for (const o of ORGANIZERS) {
    if (o.re.test(all.slice(0, 20000))) {
      r.organizer = o.name;
      break;
    }
  }

  // UF / município: "Cidade/UF" ou "Cidade - UF" no início do texto
  const ufList = UFS.map((u) => u.uf).join("|");
  const loc = new RegExp(`\\b([A-ZÀ-Ú][a-zà-ú]+(?:\\s+(?:d[aeo]s?\\s+)?[A-ZÀ-Ú][a-zà-ú]+){0,3})(?:\\s*[/–-]\\s*|,\\s*)(${ufList})\\b`).exec(`${title}\n${doc.pages.slice(0, 2).join("\n")}`);
  const locCtx = loc ? fold(`${title}\n${doc.pages.slice(0, 2).join("\n")}`.slice(Math.max(0, loc.index - 60), loc.index)) : "";
  if (loc && (/((campus|lotacao|municipio|sede|vagas? (para|em))\W*[\w\s]{0,25}|(?<!de prova |das provas |de aplicacao )local( de trabalho| de lotacao)?\s*:\s*)$/.test(locCtx) || /^campus\s/i.test(loc[1]) || loc.index < title.length)) {
    r.municipality = loc[1].replace(/^Campus\s+/i, "").replace(/^(Prefeitura|C[aâ]mara)( Municipal)? de\s+/i, "");
    r.uf = loc[2];
    evidence.local = { snippet: clean(loc[0]), page: doc.pdf ? 1 : null };
  }

  // Reservas de vagas
  const q: string[] = [];
  if (/pessoas? com deficiencia|\bpcd\b/.test(all)) q.push("pessoas com deficiência");
  if (/negros|pretos e pardos|pretas e pardas/.test(all)) q.push("pessoas negras (pretas e pardas)");
  if (/indigenas/.test(all)) q.push("indígenas");
  if (/quilombolas/.test(all)) q.push("quilombolas");
  if (q.length) r.quotas = `Reserva prevista no edital para ${q.join(", ")}`;

  // Etapas e modalidade
  const mods: string[] = [];
  for (const [label, re] of [
    ["prova objetiva", /prova objetiva|provas objetivas/],
    ["prova discursiva", /prova discursiva|redacao/],
    ["prova escrita", /prova escrita/],
    ["prova didática", /prova didatica|prova de aula|desempenho didatico/],
    ["prova prática", /prova pratica/],
    ["prova de títulos", /prova de titulos|avaliacao de titulos|analise de titulos/],
    ["defesa de memorial/plano de trabalho", /memorial|plano de trabalho/],
    ["entrevista", /entrevista/],
    ["análise curricular", /analise curricular|analise de curriculo/],
  ] as [string, RegExp][]) {
    if (re.test(all)) mods.push(label);
  }
  if (mods.length) {
    r.stagesText = mods.join("; ");
    r.examModality = /online|remota|videoconferencia/.test(all) && !/presencial/.test(all) ? "Remota" : /presencial/.test(all) ? "Presencial" : null;
  }

  // Conteúdo programático, títulos e documentos
  const sy = section(doc, /(conteudo programatico|programa da prova|programa do concurso|temas para a prova|pontos para a prova|bibliografia sugerida)/, 4000);
  if (sy) {
    r.syllabus = sy.text;
    evidence.conteudoProgramatico = { snippet: clean(sy.text.slice(0, 280)), page: sy.page };
  }
  const tit = section(doc, /(prova de titulos|avaliacao de titulos|analise de titulos|tabela de pontuacao)/, 3000);
  if (tit) {
    r.titlesCriteria = tit.text;
    evidence.titulos = { snippet: clean(tit.text.slice(0, 280)), page: tit.page };
    for (const line of tit.text.split(/\n|;/)) {
      const cl = clean(line);
      const mm = /^(.{8,160}?)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:pontos?|pts?)\b(?:.*?(?:maximo|max\.?|limite)[^\d]{0,15}(\d{1,3}(?:[.,]\d{1,2})?))?/i.exec(fold(cl));
      const m = mm ? ([mm[0], cl.slice(0, mm[1].length), mm[2], mm[3]] as (string | undefined)[]) : null;
      if (m && r.titleRules.length < 30) {
        const pts = Number(m[2]!.replace(",", "."));
        if (pts > 0 && pts <= 100) r.titleRules.push({ item: m[1]!.replace(/[-–:]+$/, "").trim(), points: pts, max: m[3] ? Number(m[3].replace(",", ".")) : null, page: tit.page });
      }
    }
  }
  const docs = section(doc, /(documentos (necessarios|exigidos|para (a )?(posse|inscricao|investidura))|documentacao (exigida|necessaria))/, 2500);
  if (docs) {
    const items = docs.text
      .split(/\n|;|(?=\b[a-z]\)\s)|(?=\b[IVX]{1,4}\s*[-–)]\s)/)
      .map((s) => clean(s.replace(/^[a-z]\)\s*|^[IVX]{1,4}\s*[-–)]\s*|^[-•]\s*/i, "")))
      .filter((s) => s.length > 10 && s.length < 220)
      .slice(1, 16);
    r.requiredDocuments = items;
    if (items.length) evidence.documentos = { snippet: clean(docs.text.slice(0, 280)), page: docs.page };
  }

  // Experiência
  const exp = find(doc, /experiencia (profissional|comprovada|minima)[^.]{0,160}/);
  if (exp) {
    r.experienceRequired = snippetAt(exp.text, exp.index, 240);
    evidence.experiencia = ev(exp, 240);
  }

  // Requisitos (texto geral usado na compatibilidade) e cargos
  const reqHits = findAll(doc, /(requisitos?( basicos| minimos| para (a )?(inscricao|investidura|posse))?|escolaridade|formacao exigida|titulacao (minima|exigida)|habilitacao exigida)[^.]{0,20}[:-]/, 30);
  const EDU_RE = /graduacao|nivel superior|curso superior|ensino superior|ensino medio|nivel medio|diploma|bacharel|licenciatura|mestrado|doutorado|tecnologo|curso tecnico/;
  const tableReq = findAll(doc, /(diploma de conclusao de curso (de )?(nivel )?superior|curso superior completo|diploma de (curso de )?graduacao|ensino medio completo|certificado de conclusao de curso de ensino medio)/, 6);
  const eduHits0 = reqHits.filter((h) => EDU_RE.test(fold(h.text.slice(h.index, h.index + 420))) && !/deficiencia|laudo medico|atendimento especial/.test(fold(h.text.slice(h.index, h.index + 200))));
  const eduHits = eduHits0.length ? eduHits0 : tableReq;
  if (eduHits.length) {
    r.requirementsText = eduHits.map((h) => snippetAt(h.text, h.index, 420)).join(" […] ");
    evidence.requisitos = ev(eduHits[0], 420);
  } else {
    const g = find(doc, /(graduacao|bacharelado|doutorado|mestrado|nivel superior|ensino medio)\s+(completo\s+)?em\s+[^.;]{3,160}/);
    if (g) {
      r.requirementsText = snippetAt(g.text, g.index, 300);
      evidence.requisitos = ev(g, 300);
    }
  }
  r.positions = detectPositions(doc, title);
  const levels = [
    ...r.positions.map((p) => p.education).filter((e): e is string => !!e),
    ...(/doutorado|titulo de doutor/.test(fold(r.requirementsText ?? "")) ? ["doutorado"] : []),
  ];
  if (levels.length) r.minEducation = levels.reduce((a, b) => (EDUCATION_RANK[a] <= EDUCATION_RANK[b] ? a : b));
  else if (/nivel superior|graduacao/.test(fold(r.requirementsText ?? ""))) r.minEducation = "superior";
  else if (/ensino medio|nivel medio/.test(all)) r.minEducation = "medio";

  // Sinais de etapa: suspensão/cancelamento (só no título ou no início, para evitar "cancelamento de inscrição")
  const head = fold(`${title} ${doc.pages[0]?.slice(0, 600) ?? ""}`);
  if (/\bsuspens(ao|o|a)\b[^.]{0,60}(concurso|processo seletivo|edital|certame)|(concurso|processo seletivo|edital|certame)[^.]{0,40}\bsuspens/.test(head)) r.stageSignal = "suspenso";
  else if (/\b(cancelamento|anulacao|revogacao)\b[^.]{0,30}(do )?(concurso|processo seletivo|edital|certame)|(concurso|edital|certame)[^.]{0,30}\b(cancelado|anulado|revogado)/.test(head)) r.stageSignal = "cancelado";
  else if (/autoriza(cao|da|do)?\b[^.]{0,60}(realizacao de )?concurso/.test(head) && !/inscric/.test(head)) r.stageSignal = "autorizado";
  else if (/\b(previsto|preve|vai abrir|abrira|comissao (organizadora )?(formada|instituida)|banca (definida|contratada|escolhida))\b/.test(head) && !/inscric/.test(head)) r.stageSignal = "previsto";

  return r;
}

/** Resumo automático, montado só com dados extraídos (sem texto gerado por IA). */
export function buildSummary(input: { institution: string; nature: string; x: ExtractedConcurso; natureLabel: string }): string {
  const { x } = input;
  const parts: string[] = [];
  parts.push(`${input.natureLabel} de ${input.institution}${x.editalNumber ? `, edital nº ${x.editalNumber}${x.editalYear ? `/${x.editalYear}` : ""}` : ""}.`);
  if (x.positions.length) parts.push(`Cargos identificados: ${x.positions.map((p) => p.title).join("; ")}.`);
  if (x.vacancies) parts.push(`${x.vacancies} vaga(s)${x.reserveList ? " e cadastro de reserva" : ""}.`);
  else if (x.reserveList) parts.push("Cadastro de reserva.");
  if (x.salaryMin) parts.push(x.salaryMax && x.salaryMax !== x.salaryMin ? `Remuneração básica entre R$ ${fmt(x.salaryMin)} e R$ ${fmt(x.salaryMax)}.` : `Remuneração básica de R$ ${fmt(x.salaryMin)}.`);
  if (x.registrationEnd) parts.push(`Inscrições ${x.registrationStart ? `de ${br(x.registrationStart)} ` : ""}até ${br(x.registrationEnd)}.`);
  if (x.stagesText) parts.push(`Etapas: ${x.stagesText}.`);
  return parts.join(" ");
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
