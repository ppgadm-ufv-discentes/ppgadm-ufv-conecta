/**
 * Rótulos e listas fixas do módulo Concursos e Carreiras.
 * Valores guardados no banco usam as chaves (sem acento); a interface mostra os rótulos.
 */

export const NATURES: Record<string, string> = {
  concurso_publico: "Concurso público",
  processo_seletivo_simplificado: "Processo seletivo simplificado",
  contratacao_temporaria: "Contratação temporária",
  professor_substituto: "Professor substituto",
  professor_visitante: "Professor visitante",
  pos_doutorado: "Pós-doutorado",
  bolsa_pesquisa: "Bolsa de pesquisa",
  selecao_pesquisador: "Seleção de pesquisadores",
  consultoria: "Consultoria em instituição pública",
  organismo_internacional: "Seleção em organismo internacional",
};

export const INSTITUTION_TYPES: Record<string, string> = {
  universidade_federal: "Universidade federal",
  instituto_federal: "Instituto federal",
  cefet: "CEFET",
  colegio_pedro_ii: "Colégio Pedro II",
  universidade_estadual: "Universidade estadual",
  prefeitura: "Prefeitura municipal",
  camara_municipal: "Câmara municipal",
  governo_estadual: "Governo estadual",
  ministerio: "Ministério",
  autarquia: "Autarquia",
  fundacao_publica: "Fundação pública",
  agencia_reguladora: "Agência reguladora",
  empresa_publica: "Empresa pública",
  tribunal: "Tribunal",
  ministerio_publico: "Ministério Público",
  assembleia_legislativa: "Assembleia Legislativa",
  consorcio_publico: "Consórcio público",
  organismo_internacional: "Organismo internacional",
  outro: "Outro órgão público",
};

/** Instituições federais de ensino (prioridade do monitoramento). */
export const FEDERAL_EDUCATION_TYPES = new Set(["universidade_federal", "instituto_federal", "cefet", "colegio_pedro_ii"]);

export const SPHERES: Record<string, string> = { federal: "Federal", estadual: "Estadual", municipal: "Municipal", internacional: "Internacional" };

export const STAGES: Record<string, string> = {
  previsto: "Previsto (sem edital)",
  autorizado: "Autorizado (sem edital)",
  edital_publicado: "Edital publicado",
  suspenso: "Suspenso",
  cancelado: "Cancelado",
  encerrado: "Encerrado",
};
/** Etapas em que ainda não há edital: nunca são apresentadas como concurso confirmado. */
export const UNCONFIRMED_STAGES = new Set(["previsto", "autorizado"]);

export const STATUS: Record<string, string> = {
  pendente_revisao: "Aguardando conferência",
  publicado: "Publicado",
  descartado: "Descartado",
  arquivado: "Arquivado",
};

export const EDUCATION: Record<string, string> = {
  fundamental: "Ensino fundamental",
  medio: "Ensino médio",
  tecnico: "Nível técnico",
  superior: "Nível superior (graduação)",
  especializacao: "Especialização",
  mestrado: "Mestrado",
  doutorado: "Doutorado",
};
export const EDUCATION_RANK: Record<string, number> = { fundamental: 1, medio: 2, tecnico: 3, superior: 4, especializacao: 5, mestrado: 6, doutorado: 7 };

export const CAREERS: Record<string, string> = {
  docente: "Carreira docente",
  tecnico_administrativo: "Carreira técnico-administrativa",
  nivel_medio: "Nível médio e técnico",
  pesquisa: "Pesquisa e pós-doutorado",
  outro: "Outras oportunidades",
};

export const REGIMES: Record<string, string> = {
  estatutario: "Estatutário (cargo efetivo)",
  celetista: "Celetista (CLT)",
  temporario: "Temporário",
  bolsa: "Bolsa",
  contrato: "Contrato administrativo",
  outro: "Outro",
};

export const TAGS: Record<string, string> = {
  administracao: "Administração",
  "administracao-publica": "Administração Pública / Gestão Pública / Políticas Públicas",
  "ciencias-sociais-aplicadas": "Ciências Sociais Aplicadas",
  multidisciplinar: "Qualquer área de formação",
  "pos-qualquer-area": "Mestrado ou doutorado em qualquer área",
  "valoriza-titulacao": "Valoriza mestrado/doutorado",
  "areas-correlatas": "Aceita áreas correlatas",
};

export const COMPAT_LEVELS: Record<string, string> = {
  compativel: "Compatível",
  possivel: "Possivelmente compatível",
  incompativel: "Incompatível",
};

export const REGIONS: Record<string, string> = { N: "Norte", NE: "Nordeste", CO: "Centro-Oeste", SE: "Sudeste", S: "Sul" };

export const UFS: { uf: string; name: string; region: keyof typeof REGIONS }[] = [
  { uf: "AC", name: "Acre", region: "N" },
  { uf: "AL", name: "Alagoas", region: "NE" },
  { uf: "AP", name: "Amapá", region: "N" },
  { uf: "AM", name: "Amazonas", region: "N" },
  { uf: "BA", name: "Bahia", region: "NE" },
  { uf: "CE", name: "Ceará", region: "NE" },
  { uf: "DF", name: "Distrito Federal", region: "CO" },
  { uf: "ES", name: "Espírito Santo", region: "SE" },
  { uf: "GO", name: "Goiás", region: "CO" },
  { uf: "MA", name: "Maranhão", region: "NE" },
  { uf: "MT", name: "Mato Grosso", region: "CO" },
  { uf: "MS", name: "Mato Grosso do Sul", region: "CO" },
  { uf: "MG", name: "Minas Gerais", region: "SE" },
  { uf: "PA", name: "Pará", region: "N" },
  { uf: "PB", name: "Paraíba", region: "NE" },
  { uf: "PR", name: "Paraná", region: "S" },
  { uf: "PE", name: "Pernambuco", region: "NE" },
  { uf: "PI", name: "Piauí", region: "NE" },
  { uf: "RJ", name: "Rio de Janeiro", region: "SE" },
  { uf: "RN", name: "Rio Grande do Norte", region: "NE" },
  { uf: "RS", name: "Rio Grande do Sul", region: "S" },
  { uf: "RO", name: "Rondônia", region: "N" },
  { uf: "RR", name: "Roraima", region: "N" },
  { uf: "SC", name: "Santa Catarina", region: "S" },
  { uf: "SP", name: "São Paulo", region: "SE" },
  { uf: "SE", name: "Sergipe", region: "NE" },
  { uf: "TO", name: "Tocantins", region: "N" },
];
export const UF_NAME: Record<string, string> = Object.fromEntries(UFS.map((u) => [u.uf, u.name]));
export const UF_REGION: Record<string, string> = Object.fromEntries(UFS.map((u) => [u.uf, u.region]));

/** Bancas organizadoras reconhecidas no texto dos editais. */
export const ORGANIZERS: { name: string; re: RegExp }[] = [
  { name: "Cebraspe", re: /\bcebraspe\b|\bcespe\b/i },
  { name: "FGV", re: /funda[cç][aã]o getulio vargas|\bfgv conhecimento\b|\bfgv\b/i },
  { name: "Instituto AOCP", re: /instituto aocp|\baocp\b/i },
  { name: "IBFC", re: /\bibfc\b/i },
  { name: "Vunesp", re: /\bvunesp\b/i },
  { name: "Fundatec", re: /\bfundatec\b/i },
  { name: "Quadrix", re: /\bquadrix\b/i },
  { name: "IADES", re: /\biades\b/i },
  { name: "FCC", re: /funda[cç][aã]o carlos chagas|\bfcc\b/i },
  { name: "Cesgranrio", re: /cesgranrio/i },
  { name: "Comvest", re: /\bcomvest\b/i },
  { name: "Comperve", re: /\bcomperve\b/i },
  { name: "Consulplan", re: /consulplan/i },
  { name: "Idecan", re: /\bidecan\b/i },
  { name: "Instituto Avalia", re: /instituto avalia/i },
  { name: "Fundep", re: /\bfundep\b/i },
  { name: "Selecon", re: /\bselecon\b/i },
  { name: "Objetiva Concursos", re: /objetiva concursos/i },
  { name: "Ibade", re: /\bibade\b/i },
  { name: "Fafipa", re: /\bfafipa\b/i },
  { name: "Cotec/Fadenor", re: /\bcotec\b|\bfadenor\b/i },
  { name: "Fumarc", re: /\bfumarc\b/i },
  { name: "Acafe", re: /\bacafe\b/i },
  { name: "IESES", re: /\bieses\b/i },
  { name: "IBGP", re: /\bibgp\b/i },
  { name: "Instituto Access", re: /instituto access|\baccess\.org\.br/i },
  { name: "Elo Assessoria e Serviços", re: /elo assessoria/i },
];

/** Perfis-padrão usados na análise de compatibilidade (seção 7 da especificação). */
export const STANDARD_PROFILES: Record<string, string> = {
  bach_adm: "Bacharel em Administração",
  bach_adm_pub: "Bacharel em Administração Pública",
  grad_qualquer: "Graduado em qualquer área",
  mestre_adm: "Mestre em Administração",
  mestre_adm_pub: "Mestre em Administração Pública",
  mestre_correlata: "Mestre em áreas correlatas",
  mestre_qualquer: "Mestre em qualquer área",
  doutor_adm: "Doutor em Administração",
  doutor_adm_pub: "Doutor em Administração Pública",
  doutor_correlata: "Doutor em áreas correlatas",
  doutor_qualquer: "Doutor em qualquer área",
  ensino_medio: "Pessoa com ensino médio",
  tecnico: "Pessoa com formação técnica",
};

export const ADM_PROFILE_KEYS = ["bach_adm", "mestre_adm", "doutor_adm", "bach_adm_pub", "mestre_adm_pub", "doutor_adm_pub"];

export const NOT_INFORMED = "Não informado";
