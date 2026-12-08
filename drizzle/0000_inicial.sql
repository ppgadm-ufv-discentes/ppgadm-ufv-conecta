CREATE TABLE "audit_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"action" text NOT NULL,
	"entity" text,
	"entity_id" text,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"journal_id" integer,
	"source_id" integer,
	"title_original" text NOT NULL,
	"summary_pt" text,
	"summary_source" text,
	"themes" text[] DEFAULT '{}'::text[] NOT NULL,
	"areas" text[] DEFAULT '{}'::text[] NOT NULL,
	"line_adherence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"adherence_score" integer DEFAULT 0 NOT NULL,
	"call_type" text DEFAULT 'call_for_papers' NOT NULL,
	"scope" text,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"page_language" text,
	"opening_date" date,
	"deadline" date,
	"publication_year" integer,
	"call_url" text NOT NULL,
	"submission_url" text,
	"apc_status" text DEFAULT 'nao_informado' NOT NULL,
	"apc_details" text,
	"status" text DEFAULT 'pendente_revisao' NOT NULL,
	"review_reasons" text[] DEFAULT '{}'::text[] NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"locked_fields" text[] DEFAULT '{}'::text[] NOT NULL,
	"fingerprint" text NOT NULL,
	"extended" boolean DEFAULT false NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_verified_at" timestamp with time zone,
	"last_changed_at" timestamp with time zone,
	"approved_by" integer,
	"approved_at" timestamp with time zone,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calls_slug_unique" UNIQUE("slug"),
	CONSTRAINT "calls_fingerprint_unique" UNIQUE("fingerprint")
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"description" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "commissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"members" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"activities" text,
	"active" boolean DEFAULT true NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commissions_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "congresses" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"acronym" text,
	"edition" text,
	"organizer" text,
	"country" text,
	"city" text,
	"modality" text,
	"themes" text[] DEFAULT '{}'::text[] NOT NULL,
	"scope" text,
	"submission_deadline" date,
	"results_date" date,
	"registration_deadline" date,
	"start_date" date,
	"end_date" date,
	"fees" text,
	"publication_options" text,
	"official_url" text,
	"status" text DEFAULT 'aguardando_divulgacao' NOT NULL,
	"detected" jsonb,
	"detected_at" timestamp with time zone,
	"last_verified_at" timestamp with time zone,
	"verification_notes" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "congresses_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "defenses" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"student_name" text NOT NULL,
	"title" text NOT NULL,
	"research_line" text,
	"advisor" text,
	"co_advisor" text,
	"committee" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"kind" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"location" text,
	"modality" text,
	"stream_url" text,
	"abstract" text,
	"invitation_url" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "defenses_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"commission_id" integer,
	"date" date,
	"url" text,
	"description" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evaluation_criteria" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"description" text,
	"cycle" text,
	"source_url" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evaluation_criteria_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"category_slug" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"all_day" boolean DEFAULT false NOT NULL,
	"modality" text,
	"location" text,
	"online_url" text,
	"responsible" text,
	"organizer" text,
	"registration_url" text,
	"links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"training_type" text,
	"program" text,
	"materials" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"certification" text,
	"workload_hours" integer,
	"commission_id" integer,
	"lab_id" integer,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "history" (
	"id" serial PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"entity_id" integer NOT NULL,
	"change_type" text NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"run_id" integer,
	"user_id" integer,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "indicator_imports" (
	"id" serial PRIMARY KEY NOT NULL,
	"base" text NOT NULL,
	"reference_year" integer,
	"file_name" text,
	"source_url" text,
	"row_count" integer DEFAULT 0 NOT NULL,
	"matched_count" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"status" text DEFAULT 'ativo' NOT NULL,
	"imported_by" integer,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_classifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"journal_id" integer NOT NULL,
	"ruleset_id" integer NOT NULL,
	"level" text NOT NULL,
	"points" integer,
	"decisive" jsonb,
	"candidates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journal_criterion_values" (
	"id" serial PRIMARY KEY NOT NULL,
	"journal_id" integer NOT NULL,
	"criterion_id" integer NOT NULL,
	"value" text NOT NULL,
	"source_url" text,
	"verified_at" date,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "journal_indicators" (
	"id" serial PRIMARY KEY NOT NULL,
	"journal_id" integer,
	"import_id" integer,
	"base" text NOT NULL,
	"issn_raw" text,
	"title_raw" text,
	"value" text,
	"numeric_value" double precision,
	"reference_year" integer,
	"category" text,
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_url" text,
	"match_method" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "journals" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"title_normalized" text NOT NULL,
	"acronym" text,
	"issn" text,
	"eissn" text,
	"publisher" text,
	"country" text,
	"homepage_url" text,
	"submission_url" text,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"apc_status" text DEFAULT 'nao_informado' NOT NULL,
	"apc_details" text,
	"apc_source_url" text,
	"indexing" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"openalex_id" text,
	"metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"areas" text[] DEFAULT '{}'::text[] NOT NULL,
	"monitored" boolean DEFAULT true NOT NULL,
	"provenance" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"notes" text,
	"last_enriched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "labs" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"acronym" text,
	"description" text,
	"status" text DEFAULT 'planejamento' NOT NULL,
	"status_note" text,
	"opening_hours" text,
	"responsible" text,
	"software" text[] DEFAULT '{}'::text[] NOT NULL,
	"scheduling_info" text,
	"scheduling_url" text,
	"materials" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"activities" text,
	"projects" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "labs_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"ip_hash" text,
	"success" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monitor_errors" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer,
	"source_id" integer,
	"url" text,
	"error_type" text NOT NULL,
	"http_status" integer,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monitor_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"trigger" text NOT NULL,
	"slot" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'executando' NOT NULL,
	"sources_checked" integer DEFAULT 0 NOT NULL,
	"items_found" integer DEFAULT 0 NOT NULL,
	"items_new" integer DEFAULT 0 NOT NULL,
	"items_updated" integer DEFAULT 0 NOT NULL,
	"errors_count" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"triggered_by" integer
);
--> statement-breakpoint
CREATE TABLE "news" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"body" text,
	"kind" text DEFAULT 'noticia' NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"published_at" timestamp with time zone,
	"author_id" integer,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "newsletter_editions" (
	"id" serial PRIMARY KEY NOT NULL,
	"period" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"subject" text NOT NULL,
	"html" text NOT NULL,
	"text" text NOT NULL,
	"status" text DEFAULT 'gerado' NOT NULL,
	"recipients" integer DEFAULT 0 NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "opportunities" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"kind" text DEFAULT 'outro' NOT NULL,
	"funder" text,
	"description" text,
	"opening_date" date,
	"deadline" date,
	"international" boolean DEFAULT false NOT NULL,
	"country" text,
	"official_url" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"source_id" integer,
	"fingerprint" text,
	"last_verified_at" timestamp with time zone,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "opportunities_slug_unique" UNIQUE("slug"),
	CONSTRAINT "opportunities_fingerprint_unique" UNIQUE("fingerprint")
);
--> statement-breakpoint
CREATE TABLE "representatives" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"body" text NOT NULL,
	"seat" text,
	"level" text,
	"term" text,
	"contact" text,
	"active" boolean DEFAULT true NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"leader" text,
	"description" text,
	"lines" text[] DEFAULT '{}'::text[] NOT NULL,
	"cnpq_url" text,
	"site_url" text,
	"contact" text,
	"active" boolean DEFAULT true NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_groups_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "research_lines" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"summary" text,
	"keywords" text[] DEFAULT '{}'::text[] NOT NULL,
	"official_url" text,
	"cycle" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "research_lines_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "rulesets" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"cycle" text NOT NULL,
	"area" text NOT NULL,
	"document_title" text NOT NULL,
	"document_url" text,
	"document_date" date,
	"page_ref" text,
	"rules" jsonb NOT NULL,
	"interpretation_notes" text,
	"active" boolean DEFAULT false NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" integer
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"url" text NOT NULL,
	"target" text DEFAULT 'calls' NOT NULL,
	"journal_id" integer,
	"congress_id" integer,
	"official" boolean DEFAULT false NOT NULL,
	"keywords" text[] DEFAULT '{}'::text[] NOT NULL,
	"mode" text DEFAULT 'listing' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_status" integer,
	"last_error" text,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"etag" text,
	"last_modified" text,
	"content_hash" text,
	"items_found" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscribers" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"interests" jsonb DEFAULT '{"areas":[],"categories":[],"lines":[]}'::jsonb NOT NULL,
	"frequency" text DEFAULT 'semanal' NOT NULL,
	"token" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	"unsubscribed_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscribers_email_unique" UNIQUE("email"),
	CONSTRAINT "subscribers_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "suggestions" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"date_text" text,
	"starts_at" timestamp with time zone,
	"url" text,
	"submitter_name" text NOT NULL,
	"submitter_email" text NOT NULL,
	"submitter_role" text,
	"consent" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"review_note" text,
	"reviewed_by" integer,
	"reviewed_at" timestamp with time zone,
	"created_entity" text,
	"created_entity_id" integer,
	"ip_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'colaborador' NOT NULL,
	"commission_id" integer,
	"active" boolean DEFAULT true NOT NULL,
	"must_change_password" boolean DEFAULT false NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_classifications" ADD CONSTRAINT "journal_classifications_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_classifications" ADD CONSTRAINT "journal_classifications_ruleset_id_rulesets_id_fk" FOREIGN KEY ("ruleset_id") REFERENCES "public"."rulesets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_criterion_values" ADD CONSTRAINT "journal_criterion_values_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_criterion_values" ADD CONSTRAINT "journal_criterion_values_criterion_id_evaluation_criteria_id_fk" FOREIGN KEY ("criterion_id") REFERENCES "public"."evaluation_criteria"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_indicators" ADD CONSTRAINT "journal_indicators_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "journal_indicators" ADD CONSTRAINT "journal_indicators_import_id_indicator_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."indicator_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calls_status_idx" ON "calls" USING btree ("status");--> statement-breakpoint
CREATE INDEX "calls_deadline_idx" ON "calls" USING btree ("deadline");--> statement-breakpoint
CREATE INDEX "defenses_starts_idx" ON "defenses" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "events_starts_idx" ON "events" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "events_category_idx" ON "events" USING btree ("category_slug");--> statement-breakpoint
CREATE INDEX "history_entity_idx" ON "history" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "jc_journal_ruleset_uq" ON "journal_classifications" USING btree ("journal_id","ruleset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "jcv_uq" ON "journal_criterion_values" USING btree ("journal_id","criterion_id");--> statement-breakpoint
CREATE INDEX "ji_journal_idx" ON "journal_indicators" USING btree ("journal_id");--> statement-breakpoint
CREATE INDEX "ji_base_idx" ON "journal_indicators" USING btree ("base");--> statement-breakpoint
CREATE INDEX "ji_issn_idx" ON "journal_indicators" USING btree ("issn_raw");--> statement-breakpoint
CREATE INDEX "journals_issn_idx" ON "journals" USING btree ("issn");--> statement-breakpoint
CREATE INDEX "journals_eissn_idx" ON "journals" USING btree ("eissn");--> statement-breakpoint
CREATE INDEX "login_attempts_email_idx" ON "login_attempts" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "monitor_errors_run_idx" ON "monitor_errors" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");