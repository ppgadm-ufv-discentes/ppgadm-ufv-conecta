export type NavItem = { href: string; label: string; children?: { href: string; label: string }[] };

/** Menu principal (12 itens, conforme a estrutura definida para o portal). */
export const NAV: NavItem[] = [
  { href: "/", label: "Início" },
  { href: "/calendario", label: "Calendário" },
  { href: "/defesas", label: "Defesas e qualificações" },
  {
    href: "/oportunidades",
    label: "Oportunidades científicas",
    children: [
      { href: "/oportunidades", label: "Radar científico" },
      { href: "/oportunidades/chamadas", label: "Chamadas de artigos abertas" },
      { href: "/oportunidades/chamadas?fluxo=somente", label: "Chamadas em fluxo contínuo" },
      { href: "/oportunidades/periodicos", label: "Periódicos e classificação" },
      { href: "/oportunidades/classificacao", label: "Como estimamos a classificação" },
    ],
  },
  { href: "/congressos", label: "Congressos e eventos" },
  { href: "/formacao", label: "Formação discente" },
  { href: "/grupos", label: "Grupos de pesquisa" },
  { href: "/laboratorios", label: "Laboratórios" },
  { href: "/editais", label: "Editais e bolsas" },
  {
    href: "/concursos",
    label: "Concursos e carreiras",
    children: [
      { href: "/concursos", label: "Concursos e seleções abertas" },
      { href: "/concursos?federal_ensino=1", label: "Instituições federais de ensino" },
      { href: "/concursos?situacao=previstos", label: "Previstos e autorizados" },
      { href: "/concursos/meu-perfil", label: "Oportunidades para meu perfil" },
      { href: "/concursos/acompanhamento", label: "Favoritos e acompanhamento" },
      { href: "/concursos/como-funciona", label: "Como funciona" },
    ],
  },
  {
    href: "/representacao",
    label: "Representação discente",
    children: [
      { href: "/representacao", label: "Comissões e representantes" },
      { href: "/representacao#reunioes", label: "Reuniões e assembleias" },
      { href: "/representacao#documentos", label: "Atas, relatórios e formulários" },
    ],
  },
  { href: "/internacionalizacao", label: "Internacionalização" },
  {
    href: "/sobre",
    label: "Sobre",
    children: [
      { href: "/sobre", label: "Sobre o portal" },
      { href: "/sobre#monitoramento", label: "Como funciona o monitoramento" },
      { href: "/noticias", label: "Notícias e comunicados" },
      { href: "/boletim", label: "Boletim PPGADM em Agenda" },
      { href: "/sugerir", label: "Sugerir atividade ou oportunidade" },
      { href: "/privacidade", label: "Privacidade e dados pessoais" },
      { href: "/acessibilidade", label: "Acessibilidade" },
    ],
  },
];
