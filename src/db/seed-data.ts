/**
 * Dados iniciais REAIS (verificáveis) e dados DEMONSTRATIVOS (marcados com isDemo).
 *
 * Reais: linhas de pesquisa (posadministracao.ufv.br/areas-de-concentracao, quadriênio 2025–2028),
 * periódicos e fontes de monitoramento (URLs verificadas em 08/12/2026), congressos (sites oficiais),
 * laboratórios do IPPDS (situação: planejamento). Datas de congressos NÃO são semeadas: o monitoramento
 * as detecta nas páginas oficiais e elas só entram no calendário após confirmação no painel.
 */

export const RESEARCH_LINES = [
  {
    slug: "estado-politicas-publicas-sociedade",
    name: "Estado, Políticas Públicas e Sociedade",
    summary:
      "Estuda a atuação do Estado diante de problemas públicos e sua relação com a sociedade: processo de políticas públicas (agenda, formulação, implementação, monitoramento e avaliação), burocracia, capacidades estatais, governança, accountability, desigualdades e participação social.",
    keywords: [
      "políticas públicas", "public policy", "public policies", "política pública", "policy process", "agenda", "formulação", "implementação", "implementation",
      "avaliação de políticas", "policy evaluation", "monitoramento", "burocracia", "bureaucracy", "street-level", "nível de rua", "capacidades estatais", "state capacity",
      "arranjos institucionais", "institutional arrangements", "governança", "governance", "accountability", "corrupção", "corruption", "desigualdade", "inequality",
      "marcadores sociais", "gênero", "gender", "raça", "race", "relações de trabalho", "setor público", "public sector", "participação social", "participation",
      "conselhos", "sindicatos", "ong", "sociedade civil", "civil society", "estado", "state", "administração pública", "public administration", "democracia", "democracy",
    ],
    officialUrl: "https://posadministracao.ufv.br/areas-de-concentracao/",
    cycle: "Quadriênio 2025–2028",
    sort: 1,
  },
  {
    slug: "gestao-publica-inovacao-desenvolvimento",
    name: "Gestão Pública, Inovação e Desenvolvimento",
    summary:
      "Investiga como práticas de gestão pública contribuem para o desenvolvimento inovador, sustentável e socioeconômico: controles financeiros, contábeis e orçamentários, transparência, economia criativa e territórios, redes colaborativas, associativismo e cooperativismo, inovação e empreendedorismo.",
    keywords: [
      "gestão pública", "public management", "inovação", "innovation", "inovação no setor público", "public sector innovation", "desenvolvimento", "development",
      "sustentabilidade", "sustainability", "sustentável", "sustainable", "socioeconômico", "contabilidade pública", "public sector accounting", "finanças públicas", "public finance",
      "orçamento", "budget", "controle", "controle interno", "auditoria", "transparência", "transparency", "disclosure", "divulgação", "economia criativa", "creative economy",
      "processos criativos", "territórios", "território", "territorial", "regional", "redes colaborativas", "collaborative networks", "colaboração", "collaboration",
      "associativismo", "cooperativismo", "cooperativas", "cooperatives", "empreendedorismo", "entrepreneurship", "bioeconomia", "bioeconomy", "governo digital", "digital government",
    ],
    officialUrl: "https://posadministracao.ufv.br/areas-de-concentracao/",
    cycle: "Quadriênio 2025–2028",
    sort: 2,
  },
];

export type SeedJournal = {
  key: string;
  title: string;
  acronym?: string;
  issn?: string;
  eissn?: string;
  publisher?: string;
  country?: string;
  homepageUrl: string;
};

/** Periódicos indicados para monitoramento. ISSNs são conferidos automaticamente no OpenAlex. */
export const JOURNALS: SeedJournal[] = [
  { key: "rap", title: "Revista de Administração Pública", acronym: "RAP", issn: "0034-7612", eissn: "1982-3134", publisher: "Fundação Getulio Vargas (FGV EBAPE)", country: "Brasil", homepageUrl: "https://periodicos.fgv.br/rap" },
  { key: "rac", title: "Revista de Administração Contemporânea", acronym: "RAC", issn: "1415-6555", eissn: "1982-7849", publisher: "ANPAD", country: "Brasil", homepageUrl: "https://rac.anpad.org.br/index.php/rac" },
  { key: "bar", title: "BAR - Brazilian Administration Review", acronym: "BAR", eissn: "1807-7692", publisher: "ANPAD", country: "Brasil", homepageUrl: "https://bar.anpad.org.br/index.php/bar" },
  { key: "rae", title: "RAE - Revista de Administração de Empresas", acronym: "RAE", issn: "0034-7590", eissn: "2178-938X", publisher: "Fundação Getulio Vargas (FGV EAESP)", country: "Brasil", homepageUrl: "https://periodicos.fgv.br/rae" },
  { key: "cebape", title: "Cadernos EBAPE.BR", acronym: "Cadernos EBAPE.BR", eissn: "1679-3951", publisher: "Fundação Getulio Vargas (FGV EBAPE)", country: "Brasil", homepageUrl: "https://periodicos.fgv.br/cadernosebape" },
  { key: "oes", title: "Organizações & Sociedade", acronym: "O&S", issn: "1413-585X", eissn: "1984-9230", publisher: "Universidade Federal da Bahia", country: "Brasil", homepageUrl: "https://periodicos.ufba.br/index.php/revistaoes" },
  { key: "apgs", title: "Administração Pública e Gestão Social", acronym: "APGS", eissn: "2175-5787", publisher: "Universidade Federal de Viçosa", country: "Brasil", homepageUrl: "https://periodicos.ufv.br/apgs" },
  { key: "ram", title: "Revista de Administração Mackenzie", acronym: "RAM", issn: "1518-6776", eissn: "1678-6971", publisher: "Universidade Presbiteriana Mackenzie", country: "Brasil", homepageUrl: "https://editorarevistas.mackenzie.br/index.php/RAM" },
  { key: "rsp", title: "Revista do Serviço Público", acronym: "RSP", issn: "0034-9240", eissn: "2357-8017", publisher: "Escola Nacional de Administração Pública (Enap)", country: "Brasil", homepageUrl: "https://revista.enap.gov.br/index.php/RSP" },
  { key: "par", title: "Public Administration Review", acronym: "PAR", issn: "0033-3352", eissn: "1540-6210", publisher: "Wiley", homepageUrl: "https://onlinelibrary.wiley.com/journal/15406210" },
  { key: "pmr", title: "Public Management Review", acronym: "PMR", issn: "1471-9037", eissn: "1471-9045", publisher: "Taylor & Francis", homepageUrl: "https://www.tandfonline.com/journals/rpxm20" },
  { key: "ps", title: "Policy Sciences", issn: "0032-2687", eissn: "1573-0891", publisher: "Springer Nature", homepageUrl: "https://link.springer.com/journal/11077" },
  { key: "jpart", title: "Journal of Public Administration Research and Theory", acronym: "JPART", issn: "1053-1858", eissn: "1477-9803", publisher: "Oxford University Press", homepageUrl: "https://academic.oup.com/jpart" },
];

export type SeedSource = {
  name: string;
  kind: "ojs" | "rss" | "html" | "congress" | "opportunity" | "search";
  url: string;
  target: "calls" | "congresses" | "opportunities";
  journalKey?: string;
  congressKey?: string;
  official: boolean;
  active: boolean;
  mode?: "listing" | "single";
  keywords?: string[];
  notes?: string;
};

export const SOURCES: SeedSource[] = [
  { name: "RAP — página inicial (FGV)", kind: "html", url: "https://periodicos.fgv.br/rap", target: "calls", journalKey: "rap", official: true, active: true, notes: "Avisos OJS desativados no site (404 em /announcement, 08/12/2026); monitorando links da página inicial." },
  { name: "RAE — página inicial (FGV)", kind: "html", url: "https://periodicos.fgv.br/rae", target: "calls", journalKey: "rae", official: true, active: true, notes: "Avisos OJS desativados no site (404 em /announcement, 08/12/2026); monitorando links da página inicial." },
  { name: "Cadernos EBAPE.BR — avisos (OJS)", kind: "ojs", url: "https://periodicos.fgv.br/cadernosebape", target: "calls", journalKey: "cebape", official: true, active: true },
  {
    name: "RAC — avisos (OJS)",
    kind: "ojs",
    url: "https://rac.anpad.org.br/index.php/rac",
    target: "calls",
    journalKey: "rac",
    official: true,
    active: false,
    notes: "Desativada: o robots.txt do site proíbe qualquer acesso automatizado (User-agent: * / Disallow: /), verificado em 08/12/2026. Acompanhe manualmente ou pela fonte de busca autorizada.",
  },
  { name: "BAR — avisos (OJS)", kind: "ojs", url: "https://bar.anpad.org.br/index.php/bar", target: "calls", journalKey: "bar", official: true, active: true },
  { name: "O&S — avisos (OJS)", kind: "ojs", url: "https://periodicos.ufba.br/index.php/revistaoes", target: "calls", journalKey: "oes", official: true, active: true },
  { name: "APGS — avisos (OJS)", kind: "ojs", url: "https://periodicos.ufv.br/apgs", target: "calls", journalKey: "apgs", official: true, active: true },
  { name: "RAM — avisos (OJS)", kind: "ojs", url: "https://editorarevistas.mackenzie.br/index.php/RAM", target: "calls", journalKey: "ram", official: true, active: true },
  { name: "Revista do Serviço Público — avisos (OJS)", kind: "ojs", url: "https://revista.enap.gov.br/index.php/RSP", target: "calls", journalKey: "rsp", official: true, active: true },
  { name: "Policy Sciences — atualizações (Springer)", kind: "html", url: "https://link.springer.com/journal/11077/updates", target: "calls", journalKey: "ps", official: true, active: true },
  {
    name: "Public Administration Review — página da revista (Wiley)",
    kind: "html",
    url: "https://onlinelibrary.wiley.com/journal/15406210",
    target: "calls",
    journalKey: "par",
    official: true,
    active: false,
    notes: "Desativada: o site retornou HTTP 403 a acesso automatizado (08/12/2026). Não contornamos bloqueios. Use a fonte de busca autorizada ou verificação manual.",
  },
  { name: "Public Management Review — página da revista (T&F)", kind: "html", url: "https://www.tandfonline.com/journals/rpxm20", target: "calls", journalKey: "pmr", official: true, active: false, notes: "Desativada: HTTP 403 a acesso automatizado (08/12/2026)." },
  { name: "JPART — página da revista (OUP)", kind: "html", url: "https://academic.oup.com/jpart", target: "calls", journalKey: "jpart", official: true, active: false, notes: "Desativada: HTTP 403 a acesso automatizado (08/12/2026)." },
  { name: "Emerald — Calls for papers", kind: "html", url: "https://www.emeraldgrouppublishing.com/calls-for-papers", target: "calls", official: true, active: false, notes: "Desativada: HTTP 403 a acesso automatizado (08/12/2026)." },
  { name: "Busca autorizada — PAR call for papers", kind: "search", url: '"Public Administration Review" "call for papers" OR "special issue"', target: "calls", journalKey: "par", official: false, active: false, notes: "Requer BRAVE_SEARCH_API_KEY. Resultados entram como 'em verificação'." },
  { name: "Busca autorizada — PMR special issue", kind: "search", url: '"Public Management Review" "special issue" "call for papers"', target: "calls", journalKey: "pmr", official: false, active: false, notes: "Requer BRAVE_SEARCH_API_KEY." },
  { name: "Busca autorizada — RAC chamadas", kind: "search", url: '"Revista de Administração Contemporânea" chamada OR "call for papers" OR "fórum"', target: "calls", journalKey: "rac", official: false, active: false, notes: "Requer BRAVE_SEARCH_API_KEY. As páginas da RAC não são lidas (robots.txt)." },
  { name: "Busca autorizada — JPART call for papers", kind: "search", url: '"Journal of Public Administration Research and Theory" "call for papers"', target: "calls", journalKey: "jpart", official: false, active: false, notes: "Requer BRAVE_SEARCH_API_KEY." },
  { name: "Busca autorizada — dossiês em administração pública", kind: "search", url: 'chamada dossiê "administração pública" OR "políticas públicas" OR "gestão social" submissões', target: "calls", official: false, active: false, notes: "Requer BRAVE_SEARCH_API_KEY." },
  // Oportunidades
  { name: "CAPES — Editais e resultados", kind: "opportunity", url: "https://www.gov.br/capes/pt-br/assuntos/editais-e-resultados-capes", target: "opportunities", official: true, active: true },
  { name: "CNPq — Chamadas abertas para submissão", kind: "opportunity", url: "https://www.gov.br/cnpq/pt-br/chamadas/abertas-para-submissao", target: "opportunities", official: true, active: true },
  { name: "UFV — Diretoria de Relações Internacionais", kind: "opportunity", url: "https://dri.ufv.br/", target: "opportunities", official: true, active: true },
];

export type SeedCongress = {
  key: string;
  name: string;
  acronym?: string;
  organizer: string;
  scope: "nacional" | "internacional";
  country?: string;
  officialUrl: string | null;
  themes?: string[];
  notes?: string;
};

export const CONGRESSES: SeedCongress[] = [
  { key: "enanpad", name: "Encontro da ANPAD", acronym: "EnANPAD", organizer: "ANPAD", scope: "nacional", country: "Brasil", officialUrl: "https://anpad.com.br/pt_br/index", themes: ["Administração", "Administração Pública", "Estudos Organizacionais", "Estratégia", "Gestão de Pessoas", "Marketing", "Finanças", "Contabilidade"] },
  { key: "enapg", name: "Encontro de Administração Pública da ANPAD", acronym: "EnAPG", organizer: "ANPAD", scope: "nacional", country: "Brasil", officialUrl: "https://anpad.com.br/pt_br/index", themes: ["Administração Pública", "Políticas Públicas", "Gestão Social"] },
  { key: "semead", name: "Seminários em Administração", acronym: "SemeAd", organizer: "FEA-USP", scope: "nacional", country: "Brasil", officialUrl: "https://semead.com.br/" },
  { key: "consad", name: "Congresso CONSAD de Gestão Pública", acronym: "CONSAD", organizer: "Conselho Nacional de Secretários de Estado da Administração (CONSAD)", scope: "nacional", country: "Brasil", officialUrl: "https://www.consad.org.br/", themes: ["Gestão Pública", "Inovação"] },
  { key: "clad", name: "Congreso Internacional del CLAD sobre la Reforma del Estado y de la Administración Pública", acronym: "CLAD", organizer: "Centro Latinoamericano de Administración para el Desarrollo (CLAD)", scope: "internacional", officialUrl: "https://clad.org/", themes: ["Administração Pública", "Reforma do Estado"] },
  { key: "aom", name: "Academy of Management Annual Meeting", acronym: "AOM", organizer: "Academy of Management", scope: "internacional", officialUrl: "https://www.aom.org/events/annual-meeting/" },
  { key: "irspm", name: "IRSPM Annual Conference", acronym: "IRSPM", organizer: "International Research Society for Public Management", scope: "internacional", officialUrl: "https://www.irspm.org/" },
  { key: "ipa", name: "International Conference in Interpretive Policy Analysis", acronym: "IPA", organizer: "International Public Policy Association (IPPA) — redes CIPN e CPSN", scope: "internacional", officialUrl: "https://www.ippapublicpolicy.org/conference/ipa2027eu-budapest/30" },
  { key: "egos", name: "EGOS Colloquium", acronym: "EGOS", organizer: "European Group for Organizational Studies", scope: "internacional", officialUrl: "https://www.egos.org/", themes: ["Estudos Organizacionais"] },
  { key: "remingep", name: "REMINGEP", acronym: "REMINGEP", organizer: "Não informado", scope: "nacional", country: "Brasil", officialUrl: null, notes: "Link oficial não localizado na verificação de 08/12/2026. Cadastre o site oficial pelo painel." },
  { key: "sinaps", name: "SINAPs", acronym: "SINAPs", organizer: "Não informado", scope: "nacional", country: "Brasil", officialUrl: null, notes: "Link oficial não localizado na verificação de 08/12/2026. Cadastre o site oficial pelo painel." },
];

export const LABS = [
  {
    slug: "labquali",
    name: "Laboratório de Pesquisa Qualitativa",
    acronym: "LabQuali",
    description: "Laboratório vinculado ao IPPDS/UFV voltado a métodos qualitativos de pesquisa. Descrição detalhada a ser publicada pela coordenação.",
    software: [] as string[],
  },
  {
    slug: "labquanti",
    name: "Laboratório de Pesquisa Quantitativa",
    acronym: "LabQuanti",
    description: "Laboratório vinculado ao IPPDS/UFV voltado a métodos quantitativos de pesquisa. Descrição detalhada a ser publicada pela coordenação.",
    software: [] as string[],
  },
  {
    slug: "lablin",
    name: "LabLin",
    acronym: "LabLin",
    description: "Laboratório vinculado ao IPPDS/UFV. Nome completo, escopo e descrição a serem confirmados pela coordenação.",
    software: [] as string[],
  },
];

export const LAB_STATUS_NOTE =
  "Em planejamento: previsão de retomada das atividades em abril de 2027, sujeita à confirmação institucional. Horários, responsáveis e softwares serão divulgados após a confirmação.";
