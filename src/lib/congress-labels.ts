export const CONGRESS_STATUS: Record<string, { label: string; cls: string; help: string }> = {
  confirmado: { label: "Datas confirmadas", cls: "tag-ok", help: "Datas conferidas pela equipe no site oficial do evento." },
  pendente_revisao: {
    label: "Datas em verificação",
    cls: "tag-review",
    help: "O monitoramento encontrou datas no site oficial; a equipe ainda precisa conferi-las antes da publicação.",
  },
  aguardando_divulgacao: { label: "Aguardando divulgação", cls: "tag-closed", help: "O site oficial ainda não divulgou as datas da próxima edição." },
  encerrado: { label: "Edição encerrada", cls: "tag-closed", help: "A edição monitorada já terminou." },
};

export const CONGRESS_DATE_FIELDS = [
  ["submissionDeadline", "Prazo de submissão de trabalhos"],
  ["resultsDate", "Divulgação dos resultados"],
  ["registrationDeadline", "Prazo de inscrição"],
  ["startDate", "Início do evento"],
  ["endDate", "Término do evento"],
] as const;
