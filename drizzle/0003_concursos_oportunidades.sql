ALTER TABLE "concursos" ADD COLUMN "registration_end_time" text;--> statement-breakpoint
ALTER TABLE "concursos" ADD COLUMN "featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "concursos" ADD COLUMN "extended" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "concursos" ADD COLUMN "authorization_text" text;--> statement-breakpoint
INSERT INTO "sources" ("name", "kind", "url", "target", "official", "mode", "active", "notes")
SELECT v.* FROM (VALUES
('UFOP — Concursos e processos seletivos (Progep)', 'html', 'https://concurso.ufop.br/', 'concursos', true, 'listing', true, 'Página oficial da UFOP com editais de professores efetivos, substitutos e técnicos administrativos.'),
('UFJF — Concursos públicos para docentes', 'html', 'https://www2.ufjf.br/concursos/concursos-publicos-efetivos/concurso-docentes/', 'concursos', true, 'listing', true, 'Página oficial da UFJF.'),
('UFJF — Seleção de professor substituto', 'html', 'https://www2.ufjf.br/concursos/processos-seletivos-simplificados/selecao-docentes-temporarios/', 'concursos', true, 'listing', true, 'Página oficial da UFJF.'),
('UFLA — Editais de concursos e seleção de servidores', 'html', 'https://sig.ufla.br/modulos/publico/editais_servidores/', 'concursos', true, 'listing', true, 'Sistema oficial da UFLA.'),
('UFSJ — Concursos para técnicos administrativos', 'html', 'https://ufsj.edu.br/secop/tecnicos_administrativos.php', 'concursos', true, 'listing', true, 'Página oficial da UFSJ.'),
('IFMG — Editais com inscrições abertas', 'html', 'https://portal.concursos.ifmg.edu.br/edital/index/abertos', 'concursos', true, 'listing', true, 'Portal oficial de concursos do IFMG.'),
('IF Sudeste MG — Concursos para servidor efetivo', 'html', 'https://www.ifsudestemg.edu.br/editais/reitoria/concurso-servidor-efetivo', 'concursos', true, 'listing', true, 'Página oficial do IF Sudeste MG.'),
('IF Sudeste MG — Seleção de professor substituto', 'html', 'https://www.ifsudestemg.edu.br/editais/reitoria/concurso-professor-substituto', 'concursos', true, 'listing', true, 'Página oficial do IF Sudeste MG.'),
('UFOPA — Concursos e seleções', 'html', 'https://concursos.ufopa.edu.br/', 'concursos', true, 'listing', true, 'Portal oficial de concursos da UFOPA.'),
('Quadrix — concursos organizados', 'html', 'https://quadrix.org.br/', 'concursos', true, 'listing', true, 'Banca organizadora (página oficial do certame).'),
('Cotec/Fadenor — concursos organizados', 'html', 'https://cotec.fadenor.com.br/', 'concursos', true, 'listing', true, 'Banca regional de Minas Gerais (página oficial do certame).'),
('Instituto Access — inscrições abertas', 'html', 'https://concursos.access.org.br/index/abertos/', 'concursos', true, 'listing', true, 'Banca organizadora (página oficial do certame).'),
('Instituto Access — novos concursos', 'html', 'https://concursos.access.org.br/index/7/', 'concursos', true, 'listing', true, 'Banca organizadora (página oficial do certame).'),
('Docente Federal — vagas para professores (descoberta)', 'html', 'https://docentefederal.com.br/vagas/', 'concursos', false, 'listing', true, 'Agregador usado apenas para descobrir oportunidades. Os dados ficam como "não confirmados" até a equipe vincular o edital oficial.')
) AS v("name", "kind", "url", "target", "official", "mode", "active", "notes")
WHERE NOT EXISTS (SELECT 1 FROM "sources" s WHERE s."url" = v."url");
