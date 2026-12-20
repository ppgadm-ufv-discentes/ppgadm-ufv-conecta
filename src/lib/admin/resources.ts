/**
 * Definição declarativa dos cadastros do painel administrativo.
 * Cada recurso descreve tabela, campos do formulário, colunas da listagem e regras de permissão.
 * As telas genéricas (/admin/[recurso]) e as ações de gravação usam estas definições.
 */
import { asc } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  categories,
  commissions,
  concursos,
  congresses,
  defenses,
  documents,
  evaluationCriteria,
  events,
  journals,
  labs,
  news,
  opportunities,
  representatives,
  researchGroups,
  researchLines,
  sources,
} from "@/db/schema";
import type { Permission } from "@/lib/auth/permissions";
import { APC_STATUS, DEFENSE_KINDS, DOCUMENT_KINDS, MODALITIES, OPPORTUNITY_KINDS, THEMATIC_AREAS, TRAINING_TYPES } from "@/lib/catalog";
import { CONGRESS_STATUS } from "@/lib/congress-labels";
import { CAREERS, EDUCATION, INSTITUTION_TYPES, NATURES, REGIMES, SPHERES, STAGES, STATUS as CONCURSO_STATUS, TAGS as CONCURSO_TAGS, UFS } from "@/lib/concursos/catalog";

export type FieldType =
  | "text"
  | "textarea"
  | "longtext"
  | "url"
  | "email"
  | "number"
  | "date"
  | "datetime"
  | "select"
  | "multiselect"
  | "checkbox"
  | "tags"
  | "links"
  | "members"
  | "committee"
  | "issn"
  | "color"
  | "decimal"
  | "positions";

export type Options = Record<string, string>;

export type FieldDef = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  options?: Options | (() => Promise<Options>);
  /** Permite valor vazio em selects. */
  emptyLabel?: string;
  default?: string | boolean | number | string[];
  /** Somente leitura depois de criado (ex.: identificadores usados em URLs). */
  createOnly?: boolean;
  group?: string;
};

export type ColumnDef = { name: string; label: string; format?: "date" | "datetime" | "bool" | "option" | "count"; options?: Options };

export type ResourceDef = {
  key: string;
  label: string;
  singular: string;
  table: PgTable;
  /** "content" = conteúdo editorial (rascunho por colaboradores, publicação por quem tem content.publish). */
  perm: "content" | Permission;
  fields: FieldDef[];
  columns: ColumnDef[];
  search: string[];
  orderBy: { column: string; dir: "asc" | "desc" };
  slug?: { from: string; random?: boolean };
  status?: { field: string; draft: string; published: string[]; options: Options };
  commissionScoped?: boolean;
  demo?: boolean;
  publicUrl?: (row: Record<string, unknown>) => string | null;
  /** Campos de data/hora atualizados automaticamente. */
  touch?: ("updatedAt" | "publishedAt" | "lastVerifiedAt")[];
  description?: string;
  canCreate?: boolean;
  canDelete?: boolean;
};

async function categoryOptions(): Promise<Options> {
  const rows = await db.select().from(categories).orderBy(asc(categories.sort));
  return Object.fromEntries(rows.map((r) => [r.slug, r.name]));
}
async function commissionOptions(): Promise<Options> {
  const rows = await db.select({ id: commissions.id, name: commissions.name }).from(commissions).orderBy(asc(commissions.name));
  return Object.fromEntries(rows.map((r) => [String(r.id), r.name]));
}
async function labOptions(): Promise<Options> {
  const rows = await db.select({ id: labs.id, name: labs.name, acronym: labs.acronym }).from(labs).orderBy(asc(labs.name));
  return Object.fromEntries(rows.map((r) => [String(r.id), r.acronym ?? r.name]));
}
async function lineOptions(): Promise<Options> {
  const rows = await db.select({ slug: researchLines.slug, name: researchLines.name }).from(researchLines).orderBy(asc(researchLines.sort));
  return Object.fromEntries(rows.map((r) => [r.slug, r.name]));
}
async function journalOptions(): Promise<Options> {
  const rows = await db.select({ id: journals.id, title: journals.title }).from(journals).orderBy(asc(journals.titleNormalized));
  return Object.fromEntries(rows.map((r) => [String(r.id), r.title]));
}
async function congressOptions(): Promise<Options> {
  const rows = await db.select({ id: congresses.id, name: congresses.name, acronym: congresses.acronym }).from(congresses).orderBy(asc(congresses.name));
  return Object.fromEntries(rows.map((r) => [String(r.id), r.acronym ?? r.name]));
}

const DEMO: FieldDef = { name: "isDemo", label: "Registro demonstrativo (fictício)", type: "checkbox", hint: "Exibe o selo “Demonstrativo”. Desmarque apenas para informações reais.", group: "Controle" };

export const RESOURCES: ResourceDef[] = [
  {
    key: "eventos",
    label: "Eventos e atividades",
    singular: "evento",
    table: events,
    perm: "content",
    description: "Atividades do calendário: eventos, cursos, reuniões, atividades de laboratórios e comissões.",
    fields: [
      { name: "title", label: "Título", type: "text", required: true },
      { name: "categorySlug", label: "Categoria do calendário", type: "select", required: true, options: categoryOptions },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "startsAt", label: "Início", type: "datetime", required: true, hint: "Horário de Brasília." },
      { name: "endsAt", label: "Término", type: "datetime", hint: "Em atividades de dia inteiro com vários dias, use 00:00 do dia seguinte ao último dia." },
      { name: "allDay", label: "Dia inteiro", type: "checkbox" },
      { name: "modality", label: "Modalidade", type: "select", options: MODALITIES, emptyLabel: "Não informada" },
      { name: "location", label: "Local", type: "text" },
      { name: "onlineUrl", label: "Link da transmissão/sala virtual", type: "url" },
      { name: "responsible", label: "Responsável", type: "text" },
      { name: "organizer", label: "Organização", type: "text" },
      { name: "registrationUrl", label: "Link de inscrição", type: "url" },
      { name: "links", label: "Links relacionados", type: "links", hint: "Um por linha, no formato: Rótulo | https://…" },
      { name: "trainingType", label: "Tipo de formação discente", type: "select", options: TRAINING_TYPES, emptyLabel: "Não é atividade de formação", group: "Formação discente" },
      { name: "program", label: "Programação", type: "textarea", group: "Formação discente" },
      { name: "materials", label: "Materiais", type: "links", group: "Formação discente", hint: "Um por linha: Rótulo | https://…" },
      { name: "certification", label: "Certificação", type: "text", group: "Formação discente", hint: "Ex.: certificado de 4 horas emitido pelo PPGADM" },
      { name: "workloadHours", label: "Carga horária (horas)", type: "number", group: "Formação discente" },
      { name: "commissionId", label: "Comissão responsável", type: "select", options: commissionOptions, emptyLabel: "Nenhuma", group: "Vínculos" },
      { name: "labId", label: "Laboratório", type: "select", options: labOptions, emptyLabel: "Nenhum", group: "Vínculos" },
      DEMO,
    ],
    columns: [
      { name: "title", label: "Título" },
      { name: "startsAt", label: "Início", format: "datetime" },
      { name: "categorySlug", label: "Categoria" },
      { name: "status", label: "Situação", format: "option", options: { rascunho: "Rascunho", publicado: "Publicado", cancelado: "Cancelado" } },
    ],
    search: ["title", "description", "responsible", "location"],
    orderBy: { column: "startsAt", dir: "desc" },
    slug: { from: "title", random: true },
    status: { field: "status", draft: "rascunho", published: ["publicado", "cancelado"], options: { rascunho: "Rascunho", publicado: "Publicado", cancelado: "Cancelado" } },
    commissionScoped: true,
    demo: true,
    publicUrl: (r) => (r.status === "publicado" ? `/calendario/evento/${r.slug}` : null),
    touch: ["updatedAt"],
  },
  {
    key: "defesas",
    label: "Defesas e qualificações",
    singular: "banca",
    table: defenses,
    perm: "content",
    description: "Bancas aprovadas aparecem automaticamente no calendário.",
    fields: [
      { name: "studentName", label: "Discente", type: "text", required: true },
      { name: "title", label: "Título do trabalho", type: "text", required: true },
      { name: "kind", label: "Tipo", type: "select", required: true, options: Object.fromEntries(Object.entries(DEFENSE_KINDS).map(([k, v]) => [k, v.label])) },
      { name: "researchLine", label: "Linha de pesquisa", type: "select", options: lineOptions, emptyLabel: "Não informada" },
      { name: "advisor", label: "Orientação", type: "text" },
      { name: "coAdvisor", label: "Coorientação", type: "text" },
      { name: "committee", label: "Banca examinadora", type: "committee", hint: "Um membro por linha: Nome | Instituição | Papel (ex.: Prof. Fulano | UFV | Presidente)" },
      { name: "startsAt", label: "Data e horário", type: "datetime", required: true, hint: "Horário de Brasília." },
      { name: "modality", label: "Modalidade", type: "select", options: MODALITIES, emptyLabel: "Não informada" },
      { name: "location", label: "Local", type: "text" },
      { name: "streamUrl", label: "Link de transmissão", type: "url" },
      { name: "abstract", label: "Resumo", type: "longtext" },
      { name: "invitationUrl", label: "Link do convite/edital de defesa", type: "url" },
      DEMO,
    ],
    columns: [
      { name: "studentName", label: "Discente" },
      { name: "kind", label: "Tipo", format: "option", options: Object.fromEntries(Object.entries(DEFENSE_KINDS).map(([k, v]) => [k, v.label])) },
      { name: "startsAt", label: "Data", format: "datetime" },
      { name: "status", label: "Situação", format: "option", options: { rascunho: "Rascunho", aprovada: "Aprovada", realizada: "Realizada", cancelada: "Cancelada" } },
    ],
    search: ["studentName", "title", "advisor"],
    orderBy: { column: "startsAt", dir: "desc" },
    slug: { from: "studentName", random: true },
    status: { field: "status", draft: "rascunho", published: ["aprovada", "realizada", "cancelada"], options: { rascunho: "Rascunho (não publicado)", aprovada: "Aprovada (publicada no calendário)", realizada: "Realizada", cancelada: "Cancelada" } },
    demo: true,
    publicUrl: (r) => (r.status === "aprovada" || r.status === "realizada" ? `/defesas/${r.slug}` : null),
    touch: ["updatedAt"],
  },
  {
    key: "noticias",
    label: "Notícias e comunicados",
    singular: "notícia",
    table: news,
    perm: "content",
    fields: [
      { name: "title", label: "Título", type: "text", required: true },
      { name: "kind", label: "Tipo", type: "select", required: true, options: { noticia: "Notícia", comunicado: "Comunicado" }, default: "noticia" },
      { name: "summary", label: "Resumo", type: "textarea" },
      { name: "body", label: "Texto", type: "longtext", hint: "Parágrafos separados por linha em branco; linhas iniciadas com “- ” viram lista; links são reconhecidos automaticamente." },
      DEMO,
    ],
    columns: [
      { name: "title", label: "Título" },
      { name: "kind", label: "Tipo", format: "option", options: { noticia: "Notícia", comunicado: "Comunicado" } },
      { name: "publishedAt", label: "Publicação", format: "datetime" },
      { name: "status", label: "Situação", format: "option", options: { rascunho: "Rascunho", publicado: "Publicado" } },
    ],
    search: ["title", "summary", "body"],
    orderBy: { column: "createdAt", dir: "desc" },
    slug: { from: "title", random: false },
    status: { field: "status", draft: "rascunho", published: ["publicado"], options: { rascunho: "Rascunho", publicado: "Publicado" } },
    demo: true,
    publicUrl: (r) => (r.status === "publicado" ? `/noticias/${r.slug}` : null),
    touch: ["updatedAt", "publishedAt"],
  },
  {
    key: "comissoes",
    label: "Comissões",
    singular: "comissão",
    table: commissions,
    perm: "content",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "members", label: "Composição", type: "members", hint: "Uma pessoa por linha: Nome | Função | Contato" },
      { name: "activities", label: "Atividades", type: "longtext" },
      { name: "sort", label: "Ordem de exibição", type: "number", default: 0 },
      { name: "active", label: "Ativa (exibida no portal)", type: "checkbox", default: true },
      DEMO,
    ],
    columns: [
      { name: "name", label: "Nome" },
      { name: "members", label: "Integrantes", format: "count" },
      { name: "active", label: "Ativa", format: "bool" },
    ],
    search: ["name", "description"],
    orderBy: { column: "sort", dir: "asc" },
    slug: { from: "name", random: false },
    commissionScoped: true,
    demo: true,
    publicUrl: (r) => (r.active ? `/representacao/${r.slug}` : null),
    touch: ["updatedAt"],
  },
  {
    key: "documentos",
    label: "Documentos",
    singular: "documento",
    table: documents,
    perm: "content",
    description: "Atas, relatórios, planejamento, formulários, consultas e projetos da representação discente.",
    fields: [
      { name: "title", label: "Título", type: "text", required: true },
      { name: "kind", label: "Tipo", type: "select", required: true, options: DOCUMENT_KINDS },
      { name: "commissionId", label: "Comissão", type: "select", options: commissionOptions, emptyLabel: "Representação discente (geral)" },
      { name: "date", label: "Data", type: "date" },
      { name: "url", label: "Link do arquivo", type: "url", hint: "Publique o arquivo em um repositório da representação (ex.: Google Drive institucional) e cole o link." },
      { name: "description", label: "Descrição", type: "textarea" },
      DEMO,
    ],
    columns: [
      { name: "title", label: "Título" },
      { name: "kind", label: "Tipo", format: "option", options: DOCUMENT_KINDS },
      { name: "date", label: "Data", format: "date" },
    ],
    search: ["title", "description"],
    orderBy: { column: "id", dir: "desc" },
    commissionScoped: true,
    demo: true,
  },
  {
    key: "representantes",
    label: "Representantes discentes",
    singular: "representante",
    table: representatives,
    perm: "content",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "body", label: "Órgão/colegiado", type: "text", required: true, hint: "Ex.: Comissão Coordenadora do PPGADM" },
      { name: "seat", label: "Vaga", type: "select", options: { titular: "Titular", suplente: "Suplente" }, emptyLabel: "Não informada" },
      { name: "level", label: "Nível", type: "select", options: { mestrado: "Mestrado", doutorado: "Doutorado" }, emptyLabel: "Não informado" },
      { name: "term", label: "Mandato", type: "text", hint: "Ex.: 2026–2027" },
      { name: "contact", label: "Contato público", type: "text", hint: "Publique apenas contatos que a pessoa autorizou." },
      { name: "note", label: "Observação", type: "text", hint: "Aparece abaixo do nome. Ex.: atuação atual. Publique apenas o que a pessoa autorizou." },
      { name: "active", label: "Ativo(a)", type: "checkbox", default: true },
      DEMO,
    ],
    columns: [
      { name: "name", label: "Nome" },
      { name: "body", label: "Órgão" },
      { name: "term", label: "Mandato" },
      { name: "active", label: "Ativo", format: "bool" },
    ],
    search: ["name", "body"],
    orderBy: { column: "body", dir: "asc" },
    demo: true,
  },
  {
    key: "grupos",
    label: "Grupos de pesquisa",
    singular: "grupo",
    table: researchGroups,
    perm: "content",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "leader", label: "Liderança", type: "text" },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "lines", label: "Linhas de pesquisa do PPGADM", type: "multiselect", options: lineOptions },
      { name: "cnpqUrl", label: "Espelho no Diretório de Grupos do CNPq", type: "url" },
      { name: "siteUrl", label: "Site do grupo", type: "url" },
      { name: "contact", label: "Contato", type: "text" },
      { name: "active", label: "Ativo", type: "checkbox", default: true },
      DEMO,
    ],
    columns: [
      { name: "name", label: "Nome" },
      { name: "leader", label: "Liderança" },
      { name: "active", label: "Ativo", format: "bool" },
    ],
    search: ["name", "leader", "description"],
    orderBy: { column: "name", dir: "asc" },
    slug: { from: "name", random: false },
    demo: true,
    publicUrl: (r) => `/grupos#${r.slug}`,
    touch: ["updatedAt"],
  },
  {
    key: "laboratorios",
    label: "Laboratórios",
    singular: "laboratório",
    table: labs,
    perm: "content",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "acronym", label: "Sigla", type: "text" },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "status", label: "Situação", type: "select", required: true, options: { planejamento: "Em planejamento", ativo: "Em funcionamento", suspenso: "Suspenso" } },
      { name: "statusNote", label: "Observação sobre a situação", type: "textarea", hint: "Ex.: previsão de reativação a confirmar." },
      { name: "responsible", label: "Responsável", type: "text" },
      { name: "openingHours", label: "Horário de funcionamento", type: "text" },
      { name: "software", label: "Software disponível", type: "tags", hint: "Separe por vírgulas." },
      { name: "schedulingInfo", label: "Como agendar", type: "textarea" },
      { name: "schedulingUrl", label: "Link de agendamento", type: "url" },
      { name: "materials", label: "Materiais", type: "links", hint: "Um por linha: Rótulo | https://…" },
      { name: "activities", label: "Atividades", type: "textarea" },
      { name: "projects", label: "Projetos", type: "textarea" },
      DEMO,
    ],
    columns: [
      { name: "acronym", label: "Sigla" },
      { name: "name", label: "Nome" },
      { name: "status", label: "Situação", format: "option", options: { planejamento: "Em planejamento", ativo: "Em funcionamento", suspenso: "Suspenso" } },
    ],
    search: ["name", "acronym", "description"],
    orderBy: { column: "name", dir: "asc" },
    slug: { from: "name", random: false },
    demo: true,
    publicUrl: (r) => `/laboratorios#${r.slug}`,
    touch: ["updatedAt"],
  },
  {
    key: "oportunidades",
    label: "Editais e oportunidades",
    singular: "oportunidade",
    table: opportunities,
    perm: "radar.review",
    description: "Editais, bolsas e oportunidades de internacionalização. Itens encontrados pelo monitoramento chegam como “em verificação”.",
    fields: [
      { name: "title", label: "Título", type: "text", required: true },
      { name: "kind", label: "Tipo", type: "select", required: true, options: OPPORTUNITY_KINDS },
      { name: "funder", label: "Órgão/instituição", type: "text" },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "openingDate", label: "Abertura", type: "date" },
      { name: "deadline", label: "Prazo final", type: "date", hint: "Somente se confirmado no edital oficial." },
      { name: "international", label: "Oportunidade internacional", type: "checkbox" },
      { name: "country", label: "País", type: "text" },
      { name: "officialUrl", label: "Link oficial", type: "url", required: true },
      DEMO,
    ],
    columns: [
      { name: "title", label: "Título" },
      { name: "kind", label: "Tipo", format: "option", options: OPPORTUNITY_KINDS },
      { name: "deadline", label: "Prazo", format: "date" },
      { name: "status", label: "Situação", format: "option", options: { rascunho: "Rascunho", pendente_revisao: "Em verificação", publicado: "Publicado", encerrado: "Encerrado" } },
    ],
    search: ["title", "funder", "description"],
    orderBy: { column: "id", dir: "desc" },
    slug: { from: "title", random: true },
    status: { field: "status", draft: "rascunho", published: ["publicado", "encerrado"], options: { rascunho: "Rascunho", pendente_revisao: "Em verificação", publicado: "Publicado", encerrado: "Encerrado" } },
    demo: true,
    publicUrl: (r) => (r.status === "publicado" ? (r.international ? `/internacionalizacao#oportunidade-${r.id}` : `/editais#edital-${r.id}`) : null),
    touch: ["updatedAt", "lastVerifiedAt"],
  },
  {
    key: "congressos",
    label: "Congressos",
    singular: "congresso",
    table: congresses,
    perm: "radar.review",
    description: "Somente datas conferidas no site oficial devem ser confirmadas. Datas confirmadas entram automaticamente no calendário.",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "acronym", label: "Sigla", type: "text" },
      { name: "edition", label: "Edição", type: "text", hint: "Ex.: 2027 ou XLIX" },
      { name: "organizer", label: "Instituição organizadora", type: "text" },
      { name: "scope", label: "Abrangência", type: "select", options: { nacional: "Nacional", internacional: "Internacional" }, emptyLabel: "Não informada" },
      { name: "city", label: "Cidade", type: "text" },
      { name: "country", label: "País", type: "text" },
      { name: "modality", label: "Modalidade", type: "select", options: MODALITIES, emptyLabel: "Não informada" },
      { name: "themes", label: "Áreas temáticas", type: "tags", hint: "Separe por vírgulas." },
      { name: "submissionDeadline", label: "Prazo de submissão", type: "date", group: "Datas (confirmar no site oficial)" },
      { name: "resultsDate", label: "Divulgação dos resultados", type: "date", group: "Datas (confirmar no site oficial)" },
      { name: "registrationDeadline", label: "Prazo de inscrição", type: "date", group: "Datas (confirmar no site oficial)" },
      { name: "startDate", label: "Início", type: "date", group: "Datas (confirmar no site oficial)" },
      { name: "endDate", label: "Término", type: "date", group: "Datas (confirmar no site oficial)" },
      { name: "fees", label: "Valores de inscrição", type: "textarea" },
      { name: "publicationOptions", label: "Possibilidades de publicação", type: "textarea" },
      { name: "officialUrl", label: "Site oficial", type: "url" },
      { name: "verificationNotes", label: "Observações da verificação", type: "textarea" },
      DEMO,
    ],
    columns: [
      { name: "acronym", label: "Sigla" },
      { name: "edition", label: "Edição" },
      { name: "submissionDeadline", label: "Submissão", format: "date" },
      { name: "status", label: "Situação", format: "option", options: Object.fromEntries(Object.entries(CONGRESS_STATUS).map(([k, v]) => [k, v.label])) },
    ],
    search: ["name", "acronym", "organizer"],
    orderBy: { column: "name", dir: "asc" },
    slug: { from: "name", random: false },
    status: {
      field: "status",
      draft: "aguardando_divulgacao",
      published: ["confirmado"],
      options: Object.fromEntries(Object.entries(CONGRESS_STATUS).map(([k, v]) => [k, v.label])),
    },
    demo: true,
    publicUrl: (r) => `/congressos/${r.slug}`,
    touch: ["updatedAt", "lastVerifiedAt"],
  },
  {
    key: "periodicos",
    label: "Periódicos",
    singular: "periódico",
    table: journals,
    perm: "radar.review",
    description: "Ao salvar, o periódico é vinculado às listas de indicadores importadas (por ISSN) e a classificação estimada é recalculada.",
    fields: [
      { name: "title", label: "Título", type: "text", required: true },
      { name: "acronym", label: "Sigla", type: "text" },
      { name: "issn", label: "ISSN (impresso)", type: "issn", hint: "Formato 0000-0000" },
      { name: "eissn", label: "e-ISSN", type: "issn", hint: "Formato 0000-0000" },
      { name: "publisher", label: "Instituição editora", type: "text" },
      { name: "country", label: "País", type: "text" },
      { name: "homepageUrl", label: "Página oficial", type: "url" },
      { name: "submissionUrl", label: "Página de submissão", type: "url" },
      { name: "languages", label: "Idiomas aceitos", type: "tags", hint: "Códigos separados por vírgula: pt, en, es" },
      { name: "apcStatus", label: "Taxa de publicação", type: "select", required: true, options: APC_STATUS, default: "nao_informado" },
      { name: "apcDetails", label: "Detalhes da taxa", type: "text" },
      { name: "apcSourceUrl", label: "Fonte da informação sobre taxa", type: "url" },
      { name: "areas", label: "Áreas temáticas", type: "multiselect", options: Object.fromEntries(THEMATIC_AREAS.map((a) => [a.slug, a.name])) },
      { name: "monitored", label: "Monitorar chamadas deste periódico", type: "checkbox", default: true },
      { name: "notes", label: "Observações internas", type: "textarea" },
    ],
    columns: [
      { name: "title", label: "Título" },
      { name: "issn", label: "ISSN" },
      { name: "eissn", label: "e-ISSN" },
      { name: "country", label: "País" },
      { name: "monitored", label: "Monitorado", format: "bool" },
    ],
    search: ["title", "acronym", "issn", "eissn", "publisher"],
    orderBy: { column: "titleNormalized", dir: "asc" },
    publicUrl: (r) => `/oportunidades/periodicos/${r.id}`,
    touch: ["updatedAt"],
  },
  {
    key: "concursos",
    label: "Concursos e carreiras",
    singular: "concurso",
    table: concursos,
    perm: "radar.review",
    description:
      "Itens encontrados pelo monitoramento chegam como “aguardando conferência”. Confira no edital oficial antes de publicar. Campos corrigidos aqui ficam protegidos contra sobrescrita automática; salvar o registro marca as alterações detectadas como conferidas.",
    fields: [
      { name: "title", label: "Título da seleção", type: "text", required: true, group: "Identificação" },
      { name: "institution", label: "Instituição", type: "text", required: true, group: "Identificação" },
      { name: "institutionAcronym", label: "Sigla da instituição", type: "text", group: "Identificação" },
      { name: "institutionType", label: "Tipo de instituição", type: "select", required: true, options: INSTITUTION_TYPES, default: "outro", group: "Identificação" },
      { name: "sphere", label: "Esfera", type: "select", options: SPHERES, emptyLabel: "Não informada", group: "Identificação" },
      { name: "nature", label: "Tipo de seleção", type: "select", required: true, options: NATURES, default: "concurso_publico", group: "Identificação" },
      { name: "careers", label: "Carreiras", type: "multiselect", options: CAREERS, group: "Identificação" },
      { name: "tags", label: "Etiquetas de formação (além das calculadas)", type: "multiselect", options: CONCURSO_TAGS, group: "Identificação" },
      { name: "editalNumber", label: "Número do edital", type: "text", group: "Identificação" },
      { name: "editalYear", label: "Ano do edital", type: "number", group: "Identificação" },
      { name: "stage", label: "Etapa", type: "select", required: true, options: STAGES, default: "edital_publicado", group: "Identificação", hint: "Previsto/autorizado: ainda sem edital." },
      { name: "confirmedOfficial", label: "Dados conferidos no edital ou página oficial", type: "checkbox", group: "Identificação" },
      { name: "featured", label: "Destacar na página inicial e na lista", type: "checkbox", group: "Identificação" },
      { name: "extended", label: "Inscrições prorrogadas", type: "checkbox", group: "Identificação" },
      { name: "authorizationText", label: "Situação da autorização (previstos e autorizados)", type: "textarea", group: "Identificação", hint: "Informe o ato ou a notícia oficial que sustenta a previsão." },
      { name: "uf", label: "UF", type: "select", options: Object.fromEntries(UFS.map((u) => [u.uf, u.name])), emptyLabel: "Nacional / não informada", group: "Local" },
      { name: "municipality", label: "Município", type: "text", group: "Local" },
      { name: "organizer", label: "Banca organizadora", type: "text", group: "Local" },
      { name: "vacancies", label: "Vagas imediatas (total do edital, sem cadastro de reserva)", type: "number", group: "Vagas e requisitos" },
      { name: "reserveList", label: "Cadastro de reserva", type: "checkbox", group: "Vagas e requisitos" },
      { name: "quotas", label: "Reserva de vagas (cotas)", type: "textarea", group: "Vagas e requisitos" },
      { name: "minEducation", label: "Escolaridade mínima", type: "select", options: EDUCATION, emptyLabel: "Não informada", group: "Vagas e requisitos" },
      { name: "requirementsText", label: "Requisitos de formação (texto do edital)", type: "textarea", group: "Vagas e requisitos", hint: "Base da análise de compatibilidade. Transcreva o trecho do edital." },
      {
        name: "positions",
        label: "Cargos",
        type: "positions",
        group: "Vagas e requisitos",
        hint: "Um bloco por cargo, separados por uma linha com ---. Linhas no formato chave: valor. Chaves: cargo, carreira, escolaridade, formacao, titulacao, area, experiencia, codigo, vagas (somente imediatas), reserva (sim/nao), cr (quantidade de cadastro de reserva), salario, taxa, rt, carga, de (dedicação exclusiva: sim/nao), local, pagina, obs.",
      },
      { name: "experienceRequired", label: "Experiência exigida", type: "textarea", group: "Vagas e requisitos" },
      { name: "regime", label: "Vínculo", type: "select", options: REGIMES, emptyLabel: "Não informado", group: "Trabalho e remuneração" },
      { name: "weeklyHours", label: "Carga horária semanal (h)", type: "number", group: "Trabalho e remuneração" },
      { name: "exclusiveDedication", label: "Dedicação exclusiva", type: "checkbox", group: "Trabalho e remuneração" },
      { name: "salaryMin", label: "Remuneração básica mínima (R$)", type: "decimal", group: "Trabalho e remuneração", hint: "Somente o vencimento básico. Não some gratificações nem benefícios." },
      { name: "salaryMax", label: "Remuneração básica máxima (R$)", type: "decimal", group: "Trabalho e remuneração" },
      { name: "salaryText", label: "Remuneração (trecho do edital)", type: "textarea", group: "Trabalho e remuneração" },
      { name: "titleBonusText", label: "Retribuição por titulação", type: "textarea", group: "Trabalho e remuneração" },
      { name: "qualificationIncentive", label: "Incentivo à qualificação", type: "textarea", group: "Trabalho e remuneração" },
      { name: "benefits", label: "Benefícios", type: "textarea", group: "Trabalho e remuneração" },
      { name: "feeText", label: "Taxa de inscrição", type: "text", group: "Datas" },
      { name: "exemptionEnd", label: "Pedido de isenção até", type: "date", group: "Datas" },
      { name: "registrationStart", label: "Início das inscrições", type: "date", group: "Datas" },
      { name: "registrationEnd", label: "Fim das inscrições", type: "date", group: "Datas" },
      { name: "registrationEndTime", label: "Horário-limite no último dia", type: "text", group: "Datas", hint: "Formato HH:MM, horário de Brasília. Deixe vazio se o edital não informar." },
      { name: "examDate", label: "Data das provas", type: "date", group: "Datas" },
      { name: "stagesText", label: "Etapas", type: "textarea", group: "Provas" },
      { name: "examModality", label: "Modalidade das provas", type: "text", group: "Provas" },
      { name: "syllabus", label: "Conteúdo programático", type: "longtext", group: "Provas" },
      { name: "titlesCriteria", label: "Critérios da prova de títulos", type: "longtext", group: "Provas" },
      { name: "requiredDocuments", label: "Documentos exigidos", type: "tags", group: "Provas", hint: "Separe por vírgulas." },
      { name: "summary", label: "Resumo", type: "textarea", group: "Links e resumo" },
      { name: "officialUrl", label: "Página oficial", type: "url", group: "Links e resumo" },
      { name: "editalUrl", label: "Edital (PDF ou página)", type: "url", group: "Links e resumo" },
      { name: "registrationUrl", label: "Página de inscrição", type: "url", group: "Links e resumo" },
      { name: "rectifications", label: "Retificações e aditivos", type: "links", group: "Links e resumo", hint: "Um por linha: Rótulo | https://…" },
      DEMO,
    ],
    columns: [
      { name: "institution", label: "Instituição" },
      { name: "title", label: "Seleção" },
      { name: "uf", label: "UF" },
      { name: "registrationEnd", label: "Inscrições até", format: "date" },
      { name: "confirmedOfficial", label: "Oficial", format: "bool" },
      { name: "status", label: "Situação", format: "option", options: CONCURSO_STATUS },
    ],
    search: ["title", "institution", "institutionAcronym", "municipality", "organizer"],
    orderBy: { column: "id", dir: "desc" },
    slug: { from: "title", random: true },
    status: { field: "status", draft: "pendente_revisao", published: ["publicado", "arquivado"], options: CONCURSO_STATUS },
    demo: true,
    publicUrl: (r) => (r.status === "publicado" || r.status === "arquivado" ? `/concursos/${r.slug}` : null),
    touch: ["updatedAt", "lastVerifiedAt"],
  },
  {
    key: "fontes",
    label: "Fontes monitoradas",
    singular: "fonte",
    table: sources,
    perm: "monitor.manage",
    description: "Cadastre feeds, páginas de anúncios (OJS), páginas de editais e sites de congressos. O robô respeita robots.txt e não contorna bloqueios.",
    fields: [
      { name: "name", label: "Nome", type: "text", required: true },
      {
        name: "kind",
        label: "Tipo de fonte",
        type: "select",
        required: true,
        options: {
          ojs: "Revista em OJS (feed + anúncios)",
          rss: "Feed RSS/Atom",
          html: "Página HTML",
          congress: "Site de congresso",
          opportunity: "Página de editais",
          search: "Consulta em API de busca",
          pci: "Listagem do PCI Concursos (somente descoberta)",
          querido_diario: "Diários municipais — API Querido Diário (endereço = consulta)",
        },
      },
      { name: "url", label: "Endereço (ou consulta, para API de busca)", type: "text", required: true },
      { name: "target", label: "Finalidade", type: "select", required: true, options: { calls: "Chamadas de periódicos", congresses: "Congressos", opportunities: "Editais e oportunidades", concursos: "Concursos e carreiras" } },
      { name: "journalId", label: "Periódico", type: "select", options: journalOptions, emptyLabel: "Nenhum / identificar automaticamente" },
      { name: "congressId", label: "Congresso", type: "select", options: congressOptions, emptyLabel: "Nenhum" },
      { name: "official", label: "Site oficial do periódico/evento/órgão", type: "checkbox", hint: "Chamadas só são confirmadas automaticamente quando vêm de fonte oficial." },
      { name: "mode", label: "Modo (páginas HTML)", type: "select", options: { listing: "Lista de links (segue os links relevantes)", single: "Página única (a própria página é a chamada)" }, default: "listing" },
      { name: "keywords", label: "Palavras-chave adicionais", type: "tags", hint: "Filtram os links relevantes além dos termos padrão." },
      { name: "active", label: "Ativa", type: "checkbox", default: true },
      { name: "notes", label: "Observações", type: "textarea" },
    ],
    columns: [
      { name: "name", label: "Nome" },
      { name: "kind", label: "Tipo" },
      { name: "lastSuccessAt", label: "Último sucesso", format: "datetime" },
      { name: "consecutiveFailures", label: "Falhas seguidas" },
      { name: "active", label: "Ativa", format: "bool" },
    ],
    search: ["name", "url", "notes"],
    orderBy: { column: "name", dir: "asc" },
    touch: ["updatedAt"],
  },
  {
    key: "categorias",
    label: "Categorias do calendário",
    singular: "categoria",
    table: categories,
    perm: "settings.manage",
    fields: [
      { name: "slug", label: "Identificador", type: "text", required: true, createOnly: true, hint: "Letras minúsculas e hífens. Não pode ser alterado depois." },
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "color", label: "Cor", type: "color", required: true, hint: "Use cores com contraste suficiente sobre fundo branco." },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "sort", label: "Ordem", type: "number", default: 0 },
      { name: "active", label: "Ativa", type: "checkbox", default: true },
    ],
    columns: [
      { name: "name", label: "Nome" },
      { name: "slug", label: "Identificador" },
      { name: "sort", label: "Ordem" },
      { name: "active", label: "Ativa", format: "bool" },
    ],
    search: ["name", "slug"],
    orderBy: { column: "sort", dir: "asc" },
  },
  {
    key: "linhas",
    label: "Linhas de pesquisa",
    singular: "linha",
    table: researchLines,
    perm: "settings.manage",
    description: "As palavras-chave são usadas para calcular a aderência das chamadas às linhas do PPGADM.",
    fields: [
      { name: "slug", label: "Identificador", type: "text", required: true, createOnly: true },
      { name: "name", label: "Nome", type: "text", required: true },
      { name: "summary", label: "Ementa", type: "textarea" },
      { name: "keywords", label: "Palavras-chave (pt, en, es)", type: "tags" },
      { name: "officialUrl", label: "Fonte oficial", type: "url" },
      { name: "cycle", label: "Vigência", type: "text" },
      { name: "sort", label: "Ordem", type: "number", default: 0 },
      { name: "active", label: "Ativa", type: "checkbox", default: true },
    ],
    columns: [
      { name: "name", label: "Nome" },
      { name: "cycle", label: "Vigência" },
      { name: "active", label: "Ativa", format: "bool" },
    ],
    search: ["name", "summary"],
    orderBy: { column: "sort", dir: "asc" },
  },
  {
    key: "criterios",
    label: "Critérios de avaliação adicionais",
    singular: "critério",
    table: evaluationCriteria,
    perm: "rules.manage",
    description: "Novos critérios da CAPES mantidos em campos separados, sem conversão para MB/B/R/F.",
    fields: [
      { name: "key", label: "Identificador", type: "text", required: true, createOnly: true },
      { name: "label", label: "Nome", type: "text", required: true },
      { name: "description", label: "Descrição", type: "textarea" },
      { name: "cycle", label: "Ciclo", type: "text" },
      { name: "sourceUrl", label: "Fonte oficial", type: "url" },
      { name: "active", label: "Ativo", type: "checkbox", default: true },
    ],
    columns: [
      { name: "label", label: "Nome" },
      { name: "cycle", label: "Ciclo" },
      { name: "active", label: "Ativo", format: "bool" },
    ],
    search: ["label", "key"],
    orderBy: { column: "label", dir: "asc" },
  },
];

export function getResource(key: string): ResourceDef | null {
  return RESOURCES.find((r) => r.key === key) ?? null;
}

/** Resolve opções assíncronas (para enviar ao formulário do navegador). */
export async function resolveOptions(fields: FieldDef[]) {
  const out: Record<string, Options> = {};
  for (const f of fields) {
    if (!f.options) continue;
    out[f.name] = typeof f.options === "function" ? await f.options() : f.options;
  }
  return out;
}
