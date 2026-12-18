/**
 * Catálogos fixos do portal: categorias do calendário, áreas temáticas, tipos e rótulos.
 * As categorias são semeadas no banco e podem ser ajustadas no painel (cores, nomes, ordem).
 */

export const DEFAULT_CATEGORIES = [
  { slug: "calendario-academico", name: "Calendário acadêmico", color: "#1050A0" },
  { slug: "defesas", name: "Defesas", color: "#00675D" },
  { slug: "qualificacoes", name: "Qualificações", color: "#4A7322" },
  { slug: "congressos", name: "Congressos científicos", color: "#6E2C85" },
  { slug: "prazos-artigos", name: "Prazos de submissão de artigos", color: "#B3261E" },
  { slug: "chamadas-periodicos", name: "Chamadas de periódicos", color: "#A8470F" },
  { slug: "cursos", name: "Cursos, oficinas e minicursos", color: "#7A6000" },
  { slug: "reunioes", name: "Reuniões e assembleias", color: "#4A4A4A" },
  { slug: "laboratorios", name: "Laboratórios", color: "#2F6F9F" },
  { slug: "editais", name: "Editais e bolsas", color: "#801010" },
  { slug: "internacionalizacao", name: "Internacionalização", color: "#00707A" },
  { slug: "institucionais", name: "Eventos institucionais", color: "#6B4F2A" },
  { slug: "integracao", name: "Atividades de integração", color: "#A33A70" },
  { slug: "concursos", name: "Concursos e carreiras", color: "#3D4F7A" },
] as const;

export type CategorySlug = (typeof DEFAULT_CATEGORIES)[number]["slug"];

/** Áreas temáticas monitoradas, com termos em português, inglês e espanhol. */
export const THEMATIC_AREAS: { slug: string; name: string; terms: string[] }[] = [
  { slug: "administracao", name: "Administração", terms: ["administração", "administracao", "management", "business", "administración", "gestão", "organizações"] },
  { slug: "administracao-publica", name: "Administração Pública", terms: ["administração pública", "public administration", "administración pública", "setor público", "public sector", "sector público", "serviço público", "public service"] },
  { slug: "gestao-publica", name: "Gestão Pública", terms: ["gestão pública", "public management", "gestión pública", "governança pública", "public governance", "new public management"] },
  { slug: "politicas-publicas", name: "Políticas Públicas", terms: ["políticas públicas", "política pública", "public policy", "public policies", "policy analysis", "políticas públicas", "policy process", "policy implementation", "policy evaluation"] },
  { slug: "gestao-social", name: "Gestão Social", terms: ["gestão social", "social management", "gestión social", "economia solidária", "solidarity economy", "terceiro setor", "third sector", "sociedade civil", "civil society"] },
  { slug: "estudos-organizacionais", name: "Estudos Organizacionais", terms: ["estudos organizacionais", "organization studies", "organizational studies", "teoria organizacional", "organization theory", "estudios organizacionales"] },
  { slug: "estrategia", name: "Estratégia", terms: ["estratégia", "strategy", "strategic management", "estrategia", "gestão estratégica"] },
  { slug: "inovacao", name: "Inovação", terms: ["inovação", "innovation", "innovación", "inovação no setor público", "public sector innovation", "transformação digital", "digital transformation", "governo digital", "digital government"] },
  { slug: "empreendedorismo", name: "Empreendedorismo", terms: ["empreendedorismo", "entrepreneurship", "emprendimiento", "startups", "empreendedor"] },
  { slug: "economia-criativa", name: "Economia Criativa", terms: ["economia criativa", "creative economy", "economía creativa", "indústrias criativas", "creative industries", "cidades criativas", "creative cities", "cultura"] },
  { slug: "desenvolvimento-territorial", name: "Desenvolvimento Territorial e Regional", terms: ["desenvolvimento territorial", "desenvolvimento regional", "regional development", "territorial development", "desarrollo territorial", "desarrollo regional", "território", "local development", "desenvolvimento local", "rural development", "desenvolvimento rural"] },
  { slug: "sustentabilidade", name: "Sustentabilidade", terms: ["sustentabilidade", "sustainability", "sostenibilidad", "sustainable development", "desenvolvimento sustentável", "ods", "sdg", "climate", "clima", "esg", "bioeconomia", "bioeconomy", "meio ambiente", "environmental"] },
  { slug: "educacao", name: "Educação", terms: ["educação", "education", "educación", "ensino", "teaching", "higher education", "ensino superior", "universidade", "university"] },
  { slug: "cts", name: "Ciência, Tecnologia e Sociedade", terms: ["ciência, tecnologia e sociedade", "science, technology and society", "science and technology studies", "sts", "cts", "política científica", "science policy"] },
  { slug: "gestao-de-pessoas", name: "Gestão de Pessoas", terms: ["gestão de pessoas", "human resource", "hrm", "recursos humanos", "gestión de personas", "people management", "trabalho", "work", "comportamento organizacional", "organizational behavior", "liderança", "leadership"] },
  { slug: "marketing", name: "Marketing", terms: ["marketing", "consumidor", "consumer", "consumo", "branding", "mercadotecnia"] },
  { slug: "financas", name: "Finanças", terms: ["finanças", "finance", "finanzas", "financial", "finanças públicas", "public finance", "orçamento", "budget"] },
  { slug: "contabilidade", name: "Contabilidade", terms: ["contabilidade", "accounting", "contabilidad", "auditoria", "auditing", "controladoria", "contabilidade pública", "public sector accounting", "disclosure", "transparência", "transparency"] },
  { slug: "metodos-de-pesquisa", name: "Métodos de Pesquisa", terms: ["métodos de pesquisa", "research methods", "metodologia", "methodology", "métodos", "qualitative", "quantitative", "qualitativa", "quantitativa", "mixed methods", "métodos mistos"] },
];

export const AREA_NAME = Object.fromEntries(THEMATIC_AREAS.map((a) => [a.slug, a.name]));

export const CALL_TYPES: Record<string, string> = {
  dossie: "Dossiê temático",
  edicao_especial: "Edição especial",
  special_issue: "Special Issue",
  call_for_papers: "Call for Papers / Chamada de artigos",
  fluxo_continuo: "Fluxo contínuo",
  capitulo_livro: "Capítulo de livro",
  coletanea: "Coletânea científica",
  outro: "Outro",
};

export const CALL_STATUS: Record<string, string> = {
  confirmada: "Confirmada",
  pendente_revisao: "Em verificação",
  encerrada: "Encerrada",
  arquivada: "Arquivada",
  descartada: "Descartada",
};

export const APC_STATUS: Record<string, string> = {
  sem_taxa: "Sem taxa de publicação",
  com_taxa: "Cobra taxa de publicação",
  nao_informado: "Não informado",
};

export const LEVELS: Record<string, { label: string; points: number | null; short: string }> = {
  MB: { label: "Muito Bom", points: 8, short: "MB" },
  B: { label: "Bom", points: 4, short: "B" },
  R: { label: "Regular", points: 2, short: "R" },
  F: { label: "Fraco", points: 1, short: "F" },
  NC: { label: "Sem classificação verificada", points: null, short: "s/c" },
};

export const DEFENSE_KINDS: Record<string, { label: string; category: "defesas" | "qualificacoes" }> = {
  "defesa-mestrado": { label: "Defesa de dissertação (mestrado)", category: "defesas" },
  "defesa-doutorado": { label: "Defesa de tese (doutorado)", category: "defesas" },
  "qualificacao-mestrado": { label: "Qualificação de mestrado", category: "qualificacoes" },
  "qualificacao-doutorado": { label: "Qualificação de doutorado", category: "qualificacoes" },
};

export const MODALITIES: Record<string, string> = {
  presencial: "Presencial",
  online: "On-line",
  hibrida: "Híbrida",
};

export const TRAINING_TYPES: Record<string, string> = {
  palestra: "Palestra",
  minicurso: "Minicurso",
  oficina: "Oficina",
  seminario: "Seminário",
  capacitacao: "Capacitação metodológica",
  software: "Curso de software",
  escrita: "Escrita científica",
  internacionalizacao: "Internacionalização",
  "teorias-em-debate": "Projeto II Teorias em Debate",
};

export const OPPORTUNITY_KINDS: Record<string, string> = {
  bolsa: "Bolsa de pesquisa",
  mobilidade: "Mobilidade acadêmica",
  "mestrado-doutorado": "Mestrado e doutorado",
  "doutorado-sanduiche": "Doutorado sanduíche",
  "estagio-pesquisa": "Estágio de pesquisa",
  intercambio: "Intercâmbio internacional",
  financiamento: "Financiamento de pesquisa",
  "auxilio-eventos": "Auxílio para participação em eventos",
  "curso-internacional": "Curso internacional",
  cooperacao: "Chamada de cooperação científica",
  outro: "Outra oportunidade",
};

export const INTERNATIONAL_KINDS = new Set(["mobilidade", "doutorado-sanduiche", "intercambio", "curso-internacional", "cooperacao"]);

export const DOCUMENT_KINDS: Record<string, string> = {
  ata: "Ata",
  relatorio: "Relatório de atividades",
  planejamento: "Planejamento anual",
  formulario: "Formulário",
  consulta: "Consulta à comunidade",
  projeto: "Projeto",
  outro: "Outro documento",
};

export const SUGGESTION_KINDS: Record<string, string> = {
  evento: "Evento",
  defesa: "Defesa ou qualificação",
  congresso: "Congresso",
  chamada: "Chamada de periódico",
  curso: "Curso ou capacitação",
  edital: "Edital ou bolsa",
  noticia: "Notícia",
  oportunidade: "Oportunidade acadêmica",
  concurso: "Concurso ou processo seletivo",
};

export const ROLES: Record<string, string> = {
  admin: "Administrador geral",
  secretaria: "Secretaria do programa",
  representacao: "Representação discente",
  comissao: "Responsável por comissão",
  colaborador: "Colaborador",
};

export const LANGUAGE_NAMES: Record<string, string> = {
  pt: "Português",
  en: "Inglês",
  es: "Espanhol",
  fr: "Francês",
  it: "Italiano",
  de: "Alemão",
};

export const INDICATOR_BASES: Record<string, { name: string; officialUrl: string; note: string }> = {
  ABDC: {
    name: "ABDC Journal Quality List",
    officialUrl: "https://abdc.edu.au/abdc-journal-quality-list/",
    note: "Lista pública do Australian Business Deans Council (planilha para download no site oficial).",
  },
  AJG: {
    name: "Academic Journal Guide (ABS/AJG)",
    officialUrl: "https://charteredabs.org/academic-journal-guide/",
    note: "Requer cadastro gratuito no site da Chartered ABS; importe a planilha manualmente.",
  },
  JCR: {
    name: "Journal Citation Reports (Clarivate)",
    officialUrl: "https://jcr.clarivate.com/",
    note: "Acesso via Portal de Periódicos CAPES; exporte o quartil (JIF Quartile) e importe em CSV.",
  },
  SJR: {
    name: "SCImago Journal Rank",
    officialUrl: "https://www.scimagojr.com/journalrank.php",
    note: "CSV público no site do SCImago (coluna SJR Best Quartile).",
  },
  SPELL: {
    name: "SPELL — Scientific Periodicals Electronic Library",
    officialUrl: "https://www.spell.org.br/",
    note: "Fator de impacto de cinco anos sem autocitação, conforme o Documento de Área.",
  },
  SCIELO: {
    name: "SciELO Brasil",
    officialUrl: "https://www.scielo.br/journals/alpha?status=current",
    note: "Lista de periódicos correntes da coleção SciELO Brasil.",
  },
  QUALIS: {
    name: "Qualis Periódicos (ciclos anteriores)",
    officialUrl: "https://sucupira-legado.capes.gov.br/sucupira/public/consultas/coleta/veiculoPublicacaoQualis/listaConsultaGeralPeriodicos.jsf",
    note: "Classificações de ciclos anteriores (ex.: 2017–2020). Exibidas separadamente, sem equivalência com MB/B/R/F.",
  },
};
