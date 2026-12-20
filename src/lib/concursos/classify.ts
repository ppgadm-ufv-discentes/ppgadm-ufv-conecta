/**
 * Classificação de oportunidades: tipo de instituição, esfera, natureza da seleção, carreiras e relevância
 * para a área de Administração. Regras explícitas (sem IA), testadas em tests/concursos.test.ts.
 */
import { foldSameLength } from "@/lib/monitor/dates-extract";

const f = (s: string) => foldSameLength(s ?? "");

const INSTITUTION_RULES: [string, RegExp][] = [
  ["colegio_pedro_ii", /colegio pedro ii|\bcp ?ii\b|\bcp2\b/],
  ["cefet", /\bcefet\b|centro federal de educacao tecnologica/],
  ["instituto_federal", /instituto federal|\bif[ -]?[a-z]{2,8}\b(?=.*(educacao|ciencia|tecnologia|campus))|\bifsudestemg\b|\bifmg\b|\bifsp\b|\bifrs\b|\bifba\b|\bifce\b|\bifpe\b|\bifsc\b|\bifpr\b|\bifgo\b|\bifrn\b/],
  ["universidade_federal", /universidade federal|\buf[a-z]{1,4}\b|\bunifesp\b|\bunb\b|\bunirio\b|\bunifal\b|\bunipampa\b|\bunila\b|\bunilab\b|\bufvjm\b|\butfpr\b|universidade tecnologica federal|fundacao universidade federal/],
  ["universidade_estadual", /universidade estadual|universidade do estado|\bue[a-z]{1,4}\b|\bunesp\b|\bunicamp\b|\busp\b|\buerj\b|\bunimontes\b|\buemg\b|\budesc\b|\buneb\b/],
  ["camara_municipal", /camara municipal|camara de vereadores/],
  ["prefeitura", /prefeitura|municipio de|secretaria municipal/],
  ["assembleia_legislativa", /assembleia legislativa|\bale[a-z]{1,2}\b/],
  ["tribunal", /tribunal|\btj[a-z]{2}\b|\btrt\b|\btre\b|\btrf\b|\bstj\b|\bstf\b|\btcu\b|\btce\b|\btst\b/],
  ["ministerio_publico", /ministerio publico|\bmp[a-z]{2}\b|\bmpf\b|\bmpt\b|defensoria publica/],
  ["agencia_reguladora", /\bagencia nacional\b|\banatel\b|\baneel\b|\banvisa\b|\bans\b|\bantt\b|\bantaq\b|\banac\b|\bancine\b|\banm\b|\bana\b(?= -| \(|$)|agencia reguladora/],
  ["ministerio", /\bministerio d[aeo]s?\b(?! publico)/],
  ["organismo_internacional", /\bonu\b|\bpnud\b|\bunesco\b|\bunicef\b|\bopas\b|\boit\b|\bfao\b|\bbid\b|banco mundial|\bcepal\b|\boei\b|organizacao das nacoes unidas|organismo internacional/],
  ["empresa_publica", /\bempresa (brasileira|publica)\b|\bebserh\b|\bpetrobras\b|\bcaixa economica\b|banco do brasil|\bbndes\b|\bcorreios\b|\bembrapa\b|\bserpro\b|\bdataprev\b|\bconab\b|\bcasa da moeda\b|\bs\.?a\.?\b/],
  ["consorcio_publico", /consorcio (publico|intermunicipal)/],
  ["fundacao_publica", /fundacao (estadual|municipal|nacional|publica)|\bfiocruz\b|\bibge\b|\bfunai\b|\bcapes\b|\bfunasa\b|\bipea\b|\bfundacao joao pinheiro\b/],
  ["autarquia", /\bautarquia\b|\binss\b|\bibama\b|\bincra\b|\bdnit\b|\bconselho regional\b|\bconselho federal\b|\bdetran\b|\bsaae\b|\binstituto de previdencia\b|\bbanco central\b/],
  ["governo_estadual", /governo do estado|secretaria (de estado|estadual)|policia (militar|civil)|corpo de bombeiros|estado d[eoa] [a-z]/],
];

export function classifyInstitution(name: string, context = ""): string {
  const n = f(name);
  for (const [type, re] of INSTITUTION_RULES) if (re.test(n)) return type;
  const c = f(context).slice(0, 3000);
  for (const [type, re] of INSTITUTION_RULES) if (re.test(c)) return type;
  return "outro";
}

export function sphereFor(type: string, name = ""): string | null {
  if (["universidade_federal", "instituto_federal", "cefet", "colegio_pedro_ii", "ministerio", "agencia_reguladora"].includes(type)) return "federal";
  if (["prefeitura", "camara_municipal", "consorcio_publico"].includes(type)) return "municipal";
  if (["universidade_estadual", "governo_estadual", "assembleia_legislativa"].includes(type)) return "estadual";
  if (type === "organismo_internacional") return "internacional";
  const n = f(name);
  if (/federal|nacional|\bda uniao\b|\btrf\b|\btrt\b|\bstj\b|\btcu\b|\bmpf\b/.test(n)) return "federal";
  if (/estado|estadual|\btj[a-z]{2}\b|\btce\b|\bmp[a-z]{2}\b/.test(n)) return "estadual";
  if (/municipal|municipio|prefeitura|camara/.test(n)) return "municipal";
  return null;
}

export function classifyNature(title: string, text = ""): string {
  const t = f(title);
  const b = f(text).slice(0, 4000);
  const rules: [string, RegExp][] = [
    ["professor_substituto", /professor(es)? substitut/],
    ["professor_visitante", /professor(es)? visitante/],
    ["pos_doutorado", /pos-?doutor|pos-?doc\b|estagio pos-doutoral/],
    ["organismo_internacional", /\bpnud\b|\bunesco\b|\bunicef\b|\bopas\b|\boit\b|organismo internacional|nacoes unidas/],
    ["consultoria", /consultor(ia)?\b/],
    ["bolsa_pesquisa", /\bbolsas? de pesquisa|\bbolsista\b|\bbolsa (dti|pdj|dcr|ppp|bpig)|programa de bolsas/],
    ["selecao_pesquisador", /selecao de pesquisador|pesquisador(es)? (visitante|colaborador)|chamada para pesquisador/],
    ["contratacao_temporaria", /contratacao temporaria|contrato temporario|tempo determinado|excepcional interesse publico/],
    ["processo_seletivo_simplificado", /processo seletivo simplificado|\bpss\b|selecao simplificada|processo seletivo/],
    ["concurso_publico", /concurso publico|concurso|edital de abertura/],
  ];
  for (const [k, re] of rules) if (re.test(t)) return k;
  for (const [k, re] of rules) if (re.test(b)) return k;
  return "concurso_publico";
}

export function careersFor(nature: string, positions: { career?: string | null }[], title: string, text = ""): string[] {
  const out = new Set<string>();
  for (const p of positions) if (p.career) out.add(p.career);
  const t = f(`${title} ${text.slice(0, 3000)}`);
  if (["professor_substituto", "professor_visitante"].includes(nature) || /\bprofessor|magisterio|docente/.test(f(title))) out.add("docente");
  if (["pos_doutorado", "bolsa_pesquisa", "selecao_pesquisador"].includes(nature)) out.add("pesquisa");
  if (/tecnico-administrativ|tecnicos administrativos em educacao|\btae\b|assistente em administracao|administrador\b/.test(t)) out.add("tecnico_administrativo");
  if (/nivel medio|ensino medio/.test(t) && !out.size) out.add("nivel_medio");
  if (!out.size) out.add("outro");
  return [...out];
}

/**
 * Relevância para discentes e egressos de Administração (prioriza o que será exibido e revisado primeiro).
 * Devolve uma pontuação de 0 a 100 e os termos encontrados.
 */
const RELEVANCE_TERMS: [RegExp, number, string][] = [
  [/administracao publica|gestao publica|politicas publicas|campo de publicas|gestao governamental/, 40, "administração/gestão pública"],
  [/\badministracao\b|\badministrador\b|ciencias administrativas/, 35, "administração"],
  [/area administrativa|apoio administrativo|especialidade administra/, 20, "área administrativa"],
  [/assistente em administracao|analista administrativo|agente administrativo|tecnico administrativo|auxiliar administrativo/, 25, "cargo administrativo"],
  [/qualquer area de formacao|qualquer area|nivel superior em qualquer|graduacao em qualquer|curso superior completo em qualquer/, 25, "qualquer área"],
  [/ciencias sociais aplicadas/, 20, "ciências sociais aplicadas"],
  [/planejamento|orcamento|gestao de projetos|analista de projetos|gestao de pessoas|logistica|licitac|compras publicas/, 12, "gestão/planejamento/orçamento"],
  [/magisterio superior|professor (efetivo|substituto|visitante)|ebtt/, 10, "docência"],
  [/doutorado|mestrado|retribuicao por titulacao|prova de titulos/, 8, "titulação"],
];

export function relevanceScore(title: string, text = ""): { score: number; matched: string[] } {
  const t = f(`${title}\n${text.slice(0, 60000)}`);
  let score = 0;
  const matched: string[] = [];
  for (const [re, w, label] of RELEVANCE_TERMS) {
    if (re.test(t)) {
      score += w;
      matched.push(label);
    }
  }
  return { score: Math.min(100, score), matched };
}

/** Termos que indicam uma oportunidade de concurso/seleção (filtro de links nas listagens). */
export const CONCURSO_RE =
  /(concurso|processo seletivo|sele[cç][aã]o|edital|professor substituto|professor visitante|contrata[cç][aã]o tempor[aá]ria|p[oó]s-?doutorado|vagas?\b|cadastro reserva|cadastro de reserva)/i;

/** Links de navegação que não são oportunidades. */
export const NAV_LINK_RE = /^(in[ií]cio|home|contato|contatos|nosso portf[oó]lio|para candidatos|para institui[cç][oõ]es|portf[oó]lio|legisla[cç][aã]o|tutoriais|faq|finalizados|nomea[cç][oõ]es|voltar|ver (todos|mais)|mais|leia mais|saiba mais|todos os concursos|busca|pesquisar|acompanhamento|certificado|login|entrar)\b/i;

/** Rótulo de link que aponta para o edital de abertura (e não para resultados, retificações etc.). */
export function isMainEditalLink(label: string, href: string): boolean {
  const l = f(label);
  // Edital consolidado: "Edital (conforme a 2ª retificação)", "Edital 1/2026 - retificado pelo edital 2/2026"
  if (/^edital\b.*(conforme|consolidad|retificado pel)/.test(l) && !/resultado|anexo/.test(l)) return true;
  if (/retifica|resultado|convoca|recurso|gabarito|homologa|classifica|aditivo|errata|cronograma|inscritos|relatorio|ata\b|anexo/.test(l)) return false;
  return /^edital\b|edital (de abertura|normativo|completo|do concurso|do processo|n[º°o.]|\d)|^(baixar|ver|acessar) (o )?edital/.test(l) || (/edital/.test(f(href)) && /\.pdf($|\?)/i.test(href) && !/retifica|resultado|convoca/.test(f(href)));
}

export function isRectificationLink(label: string): boolean {
  const l = f(label);
  // Documentos republicados "conforme a 2ª retificação" não são a retificação em si
  if (/conforme .{0,12}retifica|retificado pel/.test(l)) return false;
  return /retifica|errata|aditivo|prorroga/.test(l);
}
