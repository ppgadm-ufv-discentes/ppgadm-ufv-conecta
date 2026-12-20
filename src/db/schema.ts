/**
 * Esquema do banco de dados do PPGADM UFV Conecta (PostgreSQL).
 *
 * Convenções:
 * - Datas sem horário (prazos) usam `date` (texto ISO AAAA-MM-DD).
 * - Datas com horário usam `timestamptz` (armazenadas em UTC, exibidas em America/Sao_Paulo).
 * - `isDemo = true` identifica dados demonstrativos, que são exibidos com selo
 *   "Demonstrativo" e podem ser removidos com `npm run db:clear-demo`.
 * - Toda informação coletada automaticamente guarda a fonte (URL) e a data de verificação.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export type LinkItem = { label: string; url: string };
export type CommitteeMember = { name: string; institution?: string; role?: string };
export type CommissionMember = { name: string; role?: string; contact?: string };

/* ------------------------------------------------------------------ */
/* Usuários, sessões e auditoria                                       */
/* ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** admin | secretaria | representacao | comissao | colaborador */
  role: text("role").notNull().default("colaborador"),
  commissionId: integer("commission_id"),
  active: boolean("active").notNull().default(true),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 do token; o token em si só existe no cookie do navegador. */
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    ipHash: text("ip_hash"),
    success: boolean("success").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("login_attempts_email_idx").on(t.email, t.createdAt)],
);

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  action: text("action").notNull(),
  entity: text("entity"),
  entityId: text("entity_id"),
  details: jsonb("details"),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
  updatedBy: integer("updated_by"),
});

/* ------------------------------------------------------------------ */
/* Calendário                                                          */
/* ------------------------------------------------------------------ */

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  description: text("description"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    categorySlug: text("category_slug").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    allDay: boolean("all_day").notNull().default(false),
    /** presencial | online | hibrida */
    modality: text("modality"),
    location: text("location"),
    onlineUrl: text("online_url"),
    responsible: text("responsible"),
    organizer: text("organizer"),
    registrationUrl: text("registration_url"),
    links: jsonb("links").$type<LinkItem[]>().notNull().default(sql`'[]'::jsonb`),
    /** Formação discente: palestra | minicurso | oficina | seminario | capacitacao | software | escrita | internacionalizacao | teorias-em-debate */
    trainingType: text("training_type"),
    program: text("program"),
    materials: jsonb("materials").$type<LinkItem[]>().notNull().default(sql`'[]'::jsonb`),
    certification: text("certification"),
    workloadHours: integer("workload_hours"),
    commissionId: integer("commission_id"),
    labId: integer("lab_id"),
    /** rascunho | publicado | cancelado */
    status: text("status").notNull().default("rascunho"),
    source: text("source").notNull().default("manual"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdBy: integer("created_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("events_starts_idx").on(t.startsAt), index("events_category_idx").on(t.categorySlug)],
);

/* ------------------------------------------------------------------ */
/* Programa: linhas, bancas, grupos, laboratórios, representação       */
/* ------------------------------------------------------------------ */

export const researchLines = pgTable("research_lines", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  summary: text("summary"),
  keywords: text("keywords").array().notNull().default(sql`'{}'::text[]`),
  officialUrl: text("official_url"),
  cycle: text("cycle"),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const defenses = pgTable(
  "defenses",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    studentName: text("student_name").notNull(),
    title: text("title").notNull(),
    researchLine: text("research_line"),
    advisor: text("advisor"),
    coAdvisor: text("co_advisor"),
    committee: jsonb("committee").$type<CommitteeMember[]>().notNull().default(sql`'[]'::jsonb`),
    /** defesa-mestrado | defesa-doutorado | qualificacao-mestrado | qualificacao-doutorado */
    kind: text("kind").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    location: text("location"),
    modality: text("modality"),
    streamUrl: text("stream_url"),
    abstract: text("abstract"),
    invitationUrl: text("invitation_url"),
    /** rascunho | aprovada | realizada | cancelada */
    status: text("status").notNull().default("rascunho"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdBy: integer("created_by"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("defenses_starts_idx").on(t.startsAt)],
);

export const researchGroups = pgTable("research_groups", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  leader: text("leader"),
  description: text("description"),
  lines: text("lines").array().notNull().default(sql`'{}'::text[]`),
  cnpqUrl: text("cnpq_url"),
  siteUrl: text("site_url"),
  contact: text("contact"),
  active: boolean("active").notNull().default(true),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const labs = pgTable("labs", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  acronym: text("acronym"),
  description: text("description"),
  /** planejamento | ativo | suspenso */
  status: text("status").notNull().default("planejamento"),
  statusNote: text("status_note"),
  openingHours: text("opening_hours"),
  responsible: text("responsible"),
  software: text("software").array().notNull().default(sql`'{}'::text[]`),
  schedulingInfo: text("scheduling_info"),
  schedulingUrl: text("scheduling_url"),
  materials: jsonb("materials").$type<LinkItem[]>().notNull().default(sql`'[]'::jsonb`),
  activities: text("activities"),
  projects: text("projects"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const commissions = pgTable("commissions", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  members: jsonb("members").$type<CommissionMember[]>().notNull().default(sql`'[]'::jsonb`),
  activities: text("activities"),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const representatives = pgTable("representatives", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** Colegiado, Comissão Coordenadora, CPG etc. */
  body: text("body").notNull(),
  /** titular | suplente */
  seat: text("seat"),
  /** mestrado | doutorado */
  level: text("level"),
  term: text("term"),
  contact: text("contact"),
  /** Observação pública curta (ex.: atuação atual), autorizada pela pessoa. */
  note: text("note"),
  active: boolean("active").notNull().default(true),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
});

export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  /** ata | relatorio | planejamento | formulario | consulta | projeto | outro */
  kind: text("kind").notNull(),
  commissionId: integer("commission_id"),
  date: date("date"),
  url: text("url"),
  description: text("description"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
});

export const news = pgTable("news", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary"),
  body: text("body"),
  /** noticia | comunicado */
  kind: text("kind").notNull().default("noticia"),
  /** rascunho | publicado */
  status: text("status").notNull().default("rascunho"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  authorId: integer("author_id"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------------------------ */
/* Periódicos, indicadores e classificação (Área 27)                   */
/* ------------------------------------------------------------------ */

export type FieldProvenance = Record<string, { source: string; url?: string; fetchedAt: string }>;
export type IndexingEntry = { base: string; url?: string; verifiedAt?: string; note?: string };

export const journals = pgTable(
  "journals",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    titleNormalized: text("title_normalized").notNull(),
    acronym: text("acronym"),
    issn: text("issn"),
    eissn: text("eissn"),
    publisher: text("publisher"),
    country: text("country"),
    homepageUrl: text("homepage_url"),
    submissionUrl: text("submission_url"),
    languages: text("languages").array().notNull().default(sql`'{}'::text[]`),
    /** sem_taxa | com_taxa | nao_informado */
    apcStatus: text("apc_status").notNull().default("nao_informado"),
    apcDetails: text("apc_details"),
    apcSourceUrl: text("apc_source_url"),
    indexing: jsonb("indexing").$type<IndexingEntry[]>().notNull().default(sql`'[]'::jsonb`),
    openalexId: text("openalex_id"),
    /** Indicadores bibliométricos públicos (ex.: OpenAlex), sempre com fonte. */
    metrics: jsonb("metrics").$type<Record<string, { value: number | string; year?: number; source: string; url?: string }>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    areas: text("areas").array().notNull().default(sql`'{}'::text[]`),
    monitored: boolean("monitored").notNull().default(true),
    provenance: jsonb("provenance").$type<FieldProvenance>().notNull().default(sql`'{}'::jsonb`),
    notes: text("notes"),
    lastEnrichedAt: timestamp("last_enriched_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("journals_issn_idx").on(t.issn), index("journals_eissn_idx").on(t.eissn)],
);

export const indicatorImports = pgTable("indicator_imports", {
  id: serial("id").primaryKey(),
  /** ABDC | AJG | JCR | SJR | SPELL | SCIELO | QUALIS */
  base: text("base").notNull(),
  referenceYear: integer("reference_year"),
  fileName: text("file_name"),
  sourceUrl: text("source_url"),
  rowCount: integer("row_count").notNull().default(0),
  matchedCount: integer("matched_count").notNull().default(0),
  notes: text("notes"),
  /** ativo | substituido */
  status: text("status").notNull().default("ativo"),
  importedBy: integer("imported_by"),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
});

export const journalIndicators = pgTable(
  "journal_indicators",
  {
    id: serial("id").primaryKey(),
    journalId: integer("journal_id").references(() => journals.id, { onDelete: "set null" }),
    importId: integer("import_id").references(() => indicatorImports.id, { onDelete: "cascade" }),
    base: text("base").notNull(),
    issnRaw: text("issn_raw"),
    titleRaw: text("title_raw"),
    /** Valor original: "A*", "4", "Q1", "B2", fator de impacto etc. */
    value: text("value"),
    numericValue: doublePrecision("numeric_value"),
    referenceYear: integer("reference_year"),
    category: text("category"),
    extra: jsonb("extra").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    sourceUrl: text("source_url"),
    /** issn | titulo | manual */
    matchMethod: text("match_method"),
    createdAt: createdAt(),
  },
  (t) => [
    index("ji_journal_idx").on(t.journalId),
    index("ji_base_idx").on(t.base),
    index("ji_issn_idx").on(t.issnRaw),
  ],
);

export const rulesets = pgTable("rulesets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  cycle: text("cycle").notNull(),
  area: text("area").notNull(),
  documentTitle: text("document_title").notNull(),
  documentUrl: text("document_url"),
  documentDate: date("document_date"),
  pageRef: text("page_ref"),
  rules: jsonb("rules").notNull(),
  interpretationNotes: text("interpretation_notes"),
  active: boolean("active").notNull().default(false),
  createdBy: integer("created_by"),
  createdAt: createdAt(),
});

export const journalClassifications = pgTable(
  "journal_classifications",
  {
    id: serial("id").primaryKey(),
    journalId: integer("journal_id")
      .notNull()
      .references(() => journals.id, { onDelete: "cascade" }),
    rulesetId: integer("ruleset_id")
      .notNull()
      .references(() => rulesets.id, { onDelete: "cascade" }),
    /** MB | B | R | F | NC (não classificado / sem indicador verificado) */
    level: text("level").notNull(),
    points: integer("points"),
    decisive: jsonb("decisive").$type<ClassificationEvidence | null>(),
    candidates: jsonb("candidates").$type<ClassificationEvidence[]>().notNull().default(sql`'[]'::jsonb`),
    computedAt: timestamp("computed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("jc_journal_ruleset_uq").on(t.journalId, t.rulesetId)],
);

export type ClassificationEvidence = {
  base: string;
  value: string;
  level: string | null;
  referenceYear: number | null;
  sourceUrl: string | null;
  importId: number | null;
  importedAt: string | null;
  note?: string;
};

/** Critérios adicionais/novos da CAPES, mantidos em campos separados (sem equivalências). */
export const evaluationCriteria = pgTable("evaluation_criteria", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  description: text("description"),
  cycle: text("cycle"),
  sourceUrl: text("source_url"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const journalCriterionValues = pgTable(
  "journal_criterion_values",
  {
    id: serial("id").primaryKey(),
    journalId: integer("journal_id")
      .notNull()
      .references(() => journals.id, { onDelete: "cascade" }),
    criterionId: integer("criterion_id")
      .notNull()
      .references(() => evaluationCriteria.id, { onDelete: "cascade" }),
    value: text("value").notNull(),
    sourceUrl: text("source_url"),
    verifiedAt: date("verified_at"),
    notes: text("notes"),
  },
  (t) => [uniqueIndex("jcv_uq").on(t.journalId, t.criterionId)],
);

/* ------------------------------------------------------------------ */
/* Monitoramento automatizado                                          */
/* ------------------------------------------------------------------ */

export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** ojs | rss | html | congress | opportunity */
  kind: text("kind").notNull(),
  url: text("url").notNull(),
  /** calls | congresses | opportunities */
  target: text("target").notNull().default("calls"),
  journalId: integer("journal_id"),
  congressId: integer("congress_id"),
  /** A fonte é o site oficial do periódico/editora/evento? */
  official: boolean("official").notNull().default(false),
  /** Palavras-chave adicionais para filtrar itens (além das padrão). */
  keywords: text("keywords").array().notNull().default(sql`'{}'::text[]`),
  /** Para fontes html: "listing" (segue links) ou "single" (a própria página é a chamada) */
  mode: text("mode").notNull().default("listing"),
  active: boolean("active").notNull().default(true),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  lastStatus: integer("last_status"),
  lastError: text("last_error"),
  consecutiveFailures: integer("consecutive_failures").notNull().default(0),
  etag: text("etag"),
  lastModified: text("last_modified"),
  contentHash: text("content_hash"),
  itemsFound: integer("items_found").notNull().default(0),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type CallEvidence = {
  sourceUrl?: string;
  sourceOfficial?: boolean;
  fetchedAt?: string;
  httpStatus?: number;
  contentHash?: string;
  deadlineSnippet?: string | null;
  openingSnippet?: string | null;
  deadlineCandidates?: string[];
  aiUsed?: boolean;
  aiModel?: string | null;
  aiFields?: string[];
  altUrls?: string[];
  excerpt?: string;
};

export const calls = pgTable(
  "calls",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    journalId: integer("journal_id").references(() => journals.id, { onDelete: "set null" }),
    sourceId: integer("source_id"),
    titleOriginal: text("title_original").notNull(),
    summaryPt: text("summary_pt"),
    /** extraido | ia | manual */
    summarySource: text("summary_source"),
    themes: text("themes").array().notNull().default(sql`'{}'::text[]`),
    areas: text("areas").array().notNull().default(sql`'{}'::text[]`),
    lineAdherence: jsonb("line_adherence").$type<{ line: string; score: number; matched: string[] }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    adherenceScore: integer("adherence_score").notNull().default(0),
    /** dossie | edicao_especial | special_issue | call_for_papers | fluxo_continuo | capitulo_livro | coletanea | outro */
    callType: text("call_type").notNull().default("call_for_papers"),
    /** nacional | internacional */
    scope: text("scope"),
    languages: text("languages").array().notNull().default(sql`'{}'::text[]`),
    pageLanguage: text("page_language"),
    openingDate: date("opening_date"),
    deadline: date("deadline"),
    publicationYear: integer("publication_year"),
    callUrl: text("call_url").notNull(),
    submissionUrl: text("submission_url"),
    /** sem_taxa | com_taxa | nao_informado */
    apcStatus: text("apc_status").notNull().default("nao_informado"),
    apcDetails: text("apc_details"),
    /** confirmada | pendente_revisao | encerrada | arquivada | descartada */
    status: text("status").notNull().default("pendente_revisao"),
    reviewReasons: text("review_reasons").array().notNull().default(sql`'{}'::text[]`),
    evidence: jsonb("evidence").$type<CallEvidence>().notNull().default(sql`'{}'::jsonb`),
    /** Campos editados manualmente que o monitoramento não deve sobrescrever. */
    lockedFields: text("locked_fields").array().notNull().default(sql`'{}'::text[]`),
    fingerprint: text("fingerprint").notNull().unique(),
    extended: boolean("extended").notNull().default(false),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    lastChangedAt: timestamp("last_changed_at", { withTimezone: true }),
    approvedBy: integer("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("calls_status_idx").on(t.status), index("calls_deadline_idx").on(t.deadline)],
);

export const congresses = pgTable("congresses", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  acronym: text("acronym"),
  edition: text("edition"),
  organizer: text("organizer"),
  country: text("country"),
  city: text("city"),
  modality: text("modality"),
  themes: text("themes").array().notNull().default(sql`'{}'::text[]`),
  /** nacional | internacional */
  scope: text("scope"),
  submissionDeadline: date("submission_deadline"),
  resultsDate: date("results_date"),
  registrationDeadline: date("registration_deadline"),
  startDate: date("start_date"),
  endDate: date("end_date"),
  fees: text("fees"),
  publicationOptions: text("publication_options"),
  officialUrl: text("official_url"),
  /** confirmado | pendente_revisao | aguardando_divulgacao | encerrado */
  status: text("status").notNull().default("aguardando_divulgacao"),
  detected: jsonb("detected").$type<Record<string, { date: string; snippet: string }>>(),
  detectedAt: timestamp("detected_at", { withTimezone: true }),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  verificationNotes: text("verification_notes"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const opportunities = pgTable("opportunities", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  /** bolsa | mobilidade | mestrado-doutorado | doutorado-sanduiche | estagio-pesquisa | intercambio | financiamento | auxilio-eventos | curso-internacional | cooperacao | outro */
  kind: text("kind").notNull().default("outro"),
  funder: text("funder"),
  description: text("description"),
  openingDate: date("opening_date"),
  deadline: date("deadline"),
  international: boolean("international").notNull().default(false),
  country: text("country"),
  officialUrl: text("official_url"),
  /** publicado | pendente_revisao | encerrado | rascunho */
  status: text("status").notNull().default("rascunho"),
  sourceId: integer("source_id"),
  fingerprint: text("fingerprint").unique(),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const history = pgTable(
  "history",
  {
    id: serial("id").primaryKey(),
    /** call | congress | opportunity | journal */
    entity: text("entity").notNull(),
    entityId: integer("entity_id").notNull(),
    /** criada | prazo_alterado | status_alterado | conteudo_alterado | verificada | aprovada | arquivada | datas_detectadas */
    changeType: text("change_type").notNull(),
    oldValue: jsonb("old_value"),
    newValue: jsonb("new_value"),
    runId: integer("run_id"),
    userId: integer("user_id"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("history_entity_idx").on(t.entity, t.entityId)],
);

export const monitorRuns = pgTable("monitor_runs", {
  id: serial("id").primaryKey(),
  /** agendado | manual | api | teste */
  trigger: text("trigger").notNull(),
  /** Horário-alvo da execução agendada (ex.: 2026-12-08T12), evita duplicidade. */
  slot: text("slot"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  /** executando | concluida | concluida_com_erros | parcial | falhou */
  status: text("status").notNull().default("executando"),
  sourcesChecked: integer("sources_checked").notNull().default(0),
  itemsFound: integer("items_found").notNull().default(0),
  itemsNew: integer("items_new").notNull().default(0),
  itemsUpdated: integer("items_updated").notNull().default(0),
  errorsCount: integer("errors_count").notNull().default(0),
  notes: text("notes"),
  triggeredBy: integer("triggered_by"),
});

export const monitorErrors = pgTable(
  "monitor_errors",
  {
    id: serial("id").primaryKey(),
    runId: integer("run_id"),
    sourceId: integer("source_id"),
    url: text("url"),
    /** http | robots | timeout | rede | parse | ia | outro */
    errorType: text("error_type").notNull(),
    httpStatus: integer("http_status"),
    message: text("message").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("monitor_errors_run_idx").on(t.runId)],
);

/* ------------------------------------------------------------------ */
/* Colaboração e boletim                                               */
/* ------------------------------------------------------------------ */

export const suggestions = pgTable("suggestions", {
  id: serial("id").primaryKey(),
  /** evento | defesa | congresso | chamada | curso | edital | noticia | oportunidade */
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  dateText: text("date_text"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  url: text("url"),
  submitterName: text("submitter_name").notNull(),
  submitterEmail: text("submitter_email").notNull(),
  /** docente | discente | grupo-pesquisa | outro */
  submitterRole: text("submitter_role"),
  consent: boolean("consent").notNull().default(false),
  /** pendente | aprovada | rejeitada */
  status: text("status").notNull().default("pendente"),
  reviewNote: text("review_note"),
  reviewedBy: integer("reviewed_by"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdEntity: text("created_entity"),
  createdEntityId: integer("created_entity_id"),
  ipHash: text("ip_hash"),
  createdAt: createdAt(),
});

/** Alertas pessoais de concursos (opcionais, com o consentimento da inscrição no boletim). */
export type ConcursoAlertPrefs = {
  enabled: boolean;
  /** Perfil-padrão de formação (chave de STANDARD_PROFILES) usado para "novos concursos compatíveis". */
  profile: string | null;
  states: string[];
  federalEducation: boolean;
  followed: number[];
  notify: { novos: boolean; retificacoes: boolean; prorrogacoes: boolean; isencao: boolean; encerramento: boolean };
  /** Dias de antecedência dos avisos de fim de isenção e de inscrições. */
  alertDays: number;
  lastAlertAt?: string | null;
};
export type SubscriberInterests = { areas: string[]; categories: string[]; lines: string[]; concursos?: ConcursoAlertPrefs };

export const subscribers = pgTable("subscribers", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  interests: jsonb("interests").$type<SubscriberInterests>().notNull().default(sql`'{"areas":[],"categories":[],"lines":[]}'::jsonb`),
  /** semanal | mensal */
  frequency: text("frequency").notNull().default("semanal"),
  token: text("token").notNull().unique(),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const newsletterEditions = pgTable("newsletter_editions", {
  id: serial("id").primaryKey(),
  /** semanal | mensal */
  period: text("period").notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  subject: text("subject").notNull(),
  html: text("html").notNull(),
  text: text("text").notNull(),
  /** gerado | enviado | envio_desativado */
  status: text("status").notNull().default("gerado"),
  recipients: integer("recipients").notNull().default(0),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
});

/* ------------------------------------------------------------------ */
/* Concursos e Carreiras                                               */
/* ------------------------------------------------------------------ */

/** Trecho do edital que fundamenta um dado extraído (com página, quando o edital é PDF). */
export type ConcursoEvidence = { snippet: string; page?: number | null; url?: string | null };

/** Cargo (ou função) oferecido no edital. Valores ausentes = "Não informado". */
export type ConcursoPosition = {
  title: string;
  /** docente | tecnico_administrativo | nivel_medio | pesquisa | outro */
  career?: string | null;
  /** fundamental | medio | tecnico | superior | especializacao | mestrado | doutorado */
  education?: string | null;
  /** Formação acadêmica exigida, como escrita no edital. */
  requiredDegree?: string | null;
  /** Titulação exigida (ex.: "Doutorado em Administração ou áreas afins"). */
  requiredTitle?: string | null;
  area?: string | null;
  experience?: string | null;
  vacancies?: number | null;
  reserve?: boolean | null;
  salaryBase?: number | null;
  titleBonus?: string | null;
  weeklyHours?: number | null;
  exclusiveDedication?: boolean | null;
  location?: string | null;
  /** Página do edital onde estão os requisitos do cargo. */
  requirementsPage?: number | null;
  /** Código do cargo no edital. */
  code?: string | null;
  /** Quantidade prevista de cadastro de reserva (nunca somada às vagas imediatas). */
  reserveCount?: number | null;
  /** Taxa de inscrição do cargo (R$). Zero = gratuita. */
  fee?: number | null;
  /** Observações do edital sobre o cargo. */
  note?: string | null;
};

export type ConcursoLink = { label: string; url: string; date?: string | null };
export type ConcursoDate = { label: string; date: string; page?: number | null };
/** Regra da prova de títulos, transcrita do edital (base do simulador). */
export type TitleRule = { item: string; points: number; max?: number | null; page?: number | null };

export type ConcursoEvidenceMap = {
  sourceUrl?: string | null;
  fetchedAt?: string | null;
  pdfUrl?: string | null;
  pageCount?: number | null;
  /** Descoberto em site agregador; ainda depende de confirmação na página oficial. */
  aggregator?: boolean;
  discoveredAt?: string | null;
  fields?: Record<string, ConcursoEvidence>;
  contentHash?: string | null;
  /** Última reverificação da página oficial de um concurso publicado. */
  watch?: { at: string; ok: boolean; error?: string | null; docs?: string[] } | null;
  /** Identificador do registro no arquivo importado. */
  importKey?: string | null;
};

export const concursos = pgTable(
  "concursos",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    fingerprint: text("fingerprint").notNull().unique(),
    title: text("title").notNull(),
    institution: text("institution").notNull(),
    institutionAcronym: text("institution_acronym"),
    /** universidade_federal | instituto_federal | cefet | colegio_pedro_ii | universidade_estadual | prefeitura | camara_municipal | governo_estadual | ministerio | autarquia | fundacao_publica | agencia_reguladora | empresa_publica | tribunal | ministerio_publico | assembleia_legislativa | consorcio_publico | organismo_internacional | outro */
    institutionType: text("institution_type").notNull().default("outro"),
    /** federal | estadual | municipal | internacional */
    sphere: text("sphere"),
    editalNumber: text("edital_number"),
    editalYear: integer("edital_year"),
    /** concurso_publico | processo_seletivo_simplificado | contratacao_temporaria | professor_substituto | professor_visitante | pos_doutorado | bolsa_pesquisa | selecao_pesquisador | consultoria | organismo_internacional */
    nature: text("nature").notNull().default("concurso_publico"),
    /** docente | tecnico_administrativo | nivel_medio | pesquisa | outro */
    careers: text("careers").array().notNull().default(sql`'{}'::text[]`),
    /** Etiquetas de relevância: administracao, administracao-publica, multidisciplinar, valoriza-titulacao… */
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    /** previsto | autorizado | edital_publicado | suspenso | cancelado | encerrado */
    stage: text("stage").notNull().default("edital_publicado"),
    /** pendente_revisao | publicado | descartado | arquivado */
    status: text("status").notNull().default("pendente_revisao"),
    uf: text("uf"),
    municipality: text("municipality"),
    organizer: text("organizer"),
    vacancies: integer("vacancies"),
    reserveList: boolean("reserve_list"),
    quotas: text("quotas"),
    /** Escolaridade mínima entre os cargos. */
    minEducation: text("min_education"),
    positions: jsonb("positions").$type<ConcursoPosition[]>().notNull().default(sql`'[]'::jsonb`),
    salaryMin: doublePrecision("salary_min"),
    salaryMax: doublePrecision("salary_max"),
    salaryText: text("salary_text"),
    titleBonusText: text("title_bonus_text"),
    qualificationIncentive: text("qualification_incentive"),
    benefits: text("benefits"),
    feeText: text("fee_text"),
    exemptionEnd: date("exemption_end"),
    registrationStart: date("registration_start"),
    registrationEnd: date("registration_end"),
    /** Horário-limite das inscrições no último dia (HH:MM, horário de Brasília). */
    registrationEndTime: text("registration_end_time"),
    examDate: date("exam_date"),
    otherDates: jsonb("other_dates").$type<ConcursoDate[]>().notNull().default(sql`'[]'::jsonb`),
    stagesText: text("stages_text"),
    examModality: text("exam_modality"),
    syllabus: text("syllabus"),
    titlesCriteria: text("titles_criteria"),
    titleRules: jsonb("title_rules").$type<TitleRule[]>().notNull().default(sql`'[]'::jsonb`),
    requiredDocuments: text("required_documents").array().notNull().default(sql`'{}'::text[]`),
    weeklyHours: integer("weekly_hours"),
    exclusiveDedication: boolean("exclusive_dedication"),
    /** estatutario | celetista | temporario | bolsa | contrato | outro */
    regime: text("regime"),
    experienceRequired: text("experience_required"),
    summary: text("summary"),
    /** Trecho de requisitos usado na análise de compatibilidade. */
    requirementsText: text("requirements_text"),
    officialUrl: text("official_url"),
    editalUrl: text("edital_url"),
    registrationUrl: text("registration_url"),
    rectifications: jsonb("rectifications").$type<ConcursoLink[]>().notNull().default(sql`'[]'::jsonb`),
    evidence: jsonb("evidence").$type<ConcursoEvidenceMap>().notNull().default(sql`'{}'::jsonb`),
    /** Dados conferidos em página/edital oficial (e não só em agregador). */
    confirmedOfficial: boolean("confirmed_official").notNull().default(false),
    sourceId: integer("source_id"),
    reviewReasons: text("review_reasons").array().notNull().default(sql`'{}'::text[]`),
    /** Alterações detectadas pelo monitoramento que aguardam conferência. */
    pendingChanges: jsonb("pending_changes").$type<Record<string, { old: unknown; new: unknown; snippet?: string | null; page?: number | null; at: string }>>().notNull().default(sql`'{}'::jsonb`),
    lockedFields: text("locked_fields").array().notNull().default(sql`'{}'::text[]`),
    /** Destaque editorial na página de concursos e no início do portal. */
    featured: boolean("featured").notNull().default(false),
    /** Inscrições prorrogadas por publicação oficial. */
    extended: boolean("extended").notNull().default(false),
    /** Previstos/autorizados: ato e situação da autorização. */
    authorizationText: text("authorization_text"),
    viewCount: integer("view_count").notNull().default(0),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    lastChangedAt: timestamp("last_changed_at", { withTimezone: true }),
    approvedBy: integer("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("concursos_status_idx").on(t.status), index("concursos_reg_end_idx").on(t.registrationEnd), index("concursos_uf_idx").on(t.uf)],
);

/** Contadores diários de uso (sem dados pessoais): visualizações, exportações, perfis usados. */
export const usageCounters = pgTable(
  "usage_counters",
  {
    day: date("day").notNull(),
    key: text("key").notNull(),
    n: integer("n").notNull().default(0),
  },
  (t) => [uniqueIndex("usage_counters_uq").on(t.day, t.key)],
);
