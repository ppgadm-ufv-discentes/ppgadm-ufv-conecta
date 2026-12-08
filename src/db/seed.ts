/**
 * Carga inicial idempotente. Pode ser executada várias vezes: registros existentes não são
 * sobrescritos (as edições feitas no painel são preservadas).
 */
import crypto from "node:crypto";
import { and, eq, or } from "drizzle-orm";
import { db } from "./index";
import {
  categories,
  commissions,
  congresses,
  defenses,
  documents,
  events,
  journals,
  labs,
  news,
  representatives,
  researchGroups,
  researchLines,
  settings,
  sources,
  users,
} from "./schema";
import { CONGRESSES, JOURNALS, LAB_STATUS_NOTE, LABS, RESEARCH_LINES, SOURCES, type SeedSource } from "./seed-data";
import { DEFAULT_CATEGORIES } from "@/lib/catalog";
import { ensureDefaultRuleset } from "@/lib/classification/service";
import { normalizeTitle } from "@/lib/text";
import { DEFAULT_SCHEDULE } from "@/lib/monitor/schedule";
import { hashPassword } from "@/lib/auth/password";

type Log = (m: string) => void;

export async function seedBase(log: Log = console.log) {
  // Categorias do calendário (13, com cores de contraste AA sobre branco)
  for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
    await db.insert(categories).values({ slug: c.slug, name: c.name, color: c.color, sort: i }).onConflictDoNothing();
  }
  log(`Categorias: ${DEFAULT_CATEGORIES.length}`);

  for (const l of RESEARCH_LINES) {
    await db.insert(researchLines).values(l).onConflictDoNothing();
  }
  log(`Linhas de pesquisa: ${RESEARCH_LINES.length}`);

  const rs = await ensureDefaultRuleset();
  log(`Regras de classificação ativas: ${rs.name}`);

  // Periódicos
  const journalIds = new Map<string, number>();
  for (const j of JOURNALS) {
    const conds = [eq(journals.titleNormalized, normalizeTitle(j.title))];
    if (j.issn) conds.push(eq(journals.issn, j.issn));
    if (j.eissn) conds.push(eq(journals.eissn, j.eissn));
    const [existing] = await db.select({ id: journals.id }).from(journals).where(or(...conds));
    if (existing) {
      journalIds.set(j.key, existing.id);
      continue;
    }
    const now = new Date().toISOString();
    const [row] = await db
      .insert(journals)
      .values({
        title: j.title,
        titleNormalized: normalizeTitle(j.title),
        acronym: j.acronym ?? null,
        issn: j.issn ?? null,
        eissn: j.eissn ?? null,
        publisher: j.publisher ?? null,
        country: j.country ?? null,
        homepageUrl: j.homepageUrl,
        monitored: true,
        provenance: { homepageUrl: { source: "site oficial (verificado em 08/12/2026)", url: j.homepageUrl, fetchedAt: now } },
        notes: "ISSN/e-ISSN conferidos automaticamente no OpenAlex/DOAJ pelo monitoramento; divergências aparecem no painel.",
      })
      .returning({ id: journals.id });
    journalIds.set(j.key, row.id);
  }
  log(`Periódicos monitorados: ${JOURNALS.length}`);

  // Congressos (sem datas: são detectadas nas páginas oficiais e aprovadas no painel)
  const congressIds = new Map<string, number>();
  for (const c of CONGRESSES) {
    const [existing] = await db.select({ id: congresses.id }).from(congresses).where(eq(congresses.slug, c.key));
    if (existing) {
      congressIds.set(c.key, existing.id);
      continue;
    }
    const [row] = await db
      .insert(congresses)
      .values({
        slug: c.key,
        name: c.name,
        acronym: c.acronym ?? null,
        organizer: c.organizer,
        scope: c.scope,
        country: c.country ?? null,
        themes: c.themes ?? [],
        officialUrl: c.officialUrl,
        status: "aguardando_divulgacao",
        verificationNotes: c.notes ?? "Datas da próxima edição ainda não confirmadas no site oficial.",
      })
      .returning({ id: congresses.id });
    congressIds.set(c.key, row.id);
  }
  log(`Congressos: ${CONGRESSES.length}`);

  // Fontes de monitoramento
  const allSources: SeedSource[] = [
    ...SOURCES,
    ...CONGRESSES.filter((c) => c.officialUrl && c.key !== "enapg").map(
      (c): SeedSource => ({
        name: `${c.acronym ?? c.name} — site oficial`,
        kind: "congress",
        url: c.officialUrl!,
        target: "congresses",
        congressKey: c.key,
        official: true,
        active: true,
        notes: c.key === "enanpad" ? "Página inicial da ANPAD: as datas detectadas podem se referir a outros eventos da associação — revise antes de aprovar." : undefined,
      }),
    ),
  ];
  let createdSources = 0;
  for (const s of allSources) {
    const [existing] = await db.select({ id: sources.id }).from(sources).where(and(eq(sources.url, s.url), eq(sources.kind, s.kind)));
    if (existing) continue;
    await db.insert(sources).values({
      name: s.name,
      kind: s.kind,
      url: s.url,
      target: s.target,
      journalId: s.journalKey ? journalIds.get(s.journalKey) ?? null : null,
      congressId: s.congressKey ? congressIds.get(s.congressKey) ?? null : null,
      official: s.official,
      active: s.active,
      mode: s.mode ?? "listing",
      keywords: s.keywords ?? [],
      notes: s.notes ?? null,
    });
    createdSources++;
  }
  log(`Fontes de monitoramento: ${allSources.length} (${createdSources} novas)`);

  // Laboratórios do IPPDS (planejamento)
  for (const l of LABS) {
    await db
      .insert(labs)
      .values({ ...l, status: "planejamento", statusNote: LAB_STATUS_NOTE })
      .onConflictDoNothing();
  }
  log(`Laboratórios: ${LABS.length} (em planejamento)`);

  await db.insert(settings).values({ key: "monitor_schedule", value: DEFAULT_SCHEDULE }).onConflictDoNothing();

  // Comunicado real sobre o próprio portal
  await db
    .insert(news)
    .values({
      slug: "portal-em-implantacao",
      title: "PPGADM UFV Conecta em fase de implantação",
      summary:
        "O portal é uma iniciativa da representação discente do PPGADM/UFV e ainda não é um canal oficial da UFV. As informações devem ser conferidas nas fontes oficiais indicadas em cada página.",
      body:
        "O PPGADM UFV Conecta reúne, em um só lugar, o calendário do programa, defesas e qualificações, chamadas de periódicos, congressos, editais e atividades de formação.\n\nAs chamadas de periódicos e as datas de congressos são coletadas automaticamente em sites oficiais três vezes ao dia. Itens sem evidência suficiente ficam em revisão e só são publicados após conferência pela equipe.\n\nAs classificações de periódicos exibidas são estimativas baseadas nas regras do Documento de Área 27 da CAPES (quadriênio 2025–2028) e não substituem a classificação oficial.\n\nSugestões de atividades e oportunidades podem ser enviadas pelo formulário “Sugerir atividade ou oportunidade”.",
      kind: "comunicado",
      status: "publicado",
      publishedAt: new Date(),
    })
    .onConflictDoNothing();
}

function at(daysFromNow: number, hour: number, minute = 0) {
  // Horário de Brasília (UTC−3, sem horário de verão desde 2019)
  const d = new Date();
  const utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysFromNow, hour + 3, minute);
  return new Date(utc);
}

/** Dados DEMONSTRATIVOS (isDemo = true), exibidos com selo e removíveis com `npm run db:clear-demo`. */
export async function seedDemo(log: Log = console.log, opts: { adminPasswordFile?: string } = {}) {
  const [already] = await db.select({ id: events.id }).from(events).where(eq(events.isDemo, true)).limit(1);
  if (already) {
    log("Dados demonstrativos já existem — nada a fazer.");
    return;
  }
  const [c1] = await db
    .insert(commissions)
    .values({
      slug: "comissao-eventos-integracao-exemplo",
      name: "Comissão de Eventos e Integração (exemplo)",
      description: "Comissão fictícia para demonstrar a estrutura: descrição, composição, atividades e calendário próprio.",
      members: [
        { name: "Integrante exemplo 1", role: "Coordenação" },
        { name: "Integrante exemplo 2", role: "Membro" },
      ],
      activities: "Organização de atividades de integração e acolhimento (exemplo).",
      sort: 1,
      isDemo: true,
    })
    .returning();
  await db.insert(commissions).values({
    slug: "comissao-comunicacao-exemplo",
    name: "Comissão de Comunicação (exemplo)",
    description: "Comissão fictícia para demonstração.",
    members: [{ name: "Integrante exemplo 3", role: "Coordenação" }],
    sort: 2,
    isDemo: true,
  });
  await db.insert(representatives).values([
    { name: "Representante exemplo (titular)", body: "Colegiado do PPGADM", seat: "titular", level: "doutorado", term: "2026–2027", isDemo: true },
    { name: "Representante exemplo (suplente)", body: "Colegiado do PPGADM", seat: "suplente", level: "mestrado", term: "2026–2027", isDemo: true },
  ]);
  await db.insert(documents).values({ title: "Ata de assembleia discente (exemplo)", kind: "ata", commissionId: c1.id, date: new Date().toISOString().slice(0, 10), description: "Documento fictício para demonstração.", isDemo: true });

  await db.insert(events).values([
    {
      slug: "exemplo-teorias-em-debate",
      title: "Projeto II Teorias em Debate — sessão (exemplo)",
      description: "Sessão fictícia para demonstrar o cadastro de atividades de formação, com programação, materiais e certificação.",
      categorySlug: "cursos",
      startsAt: at(7, 14),
      endsAt: at(7, 17),
      modality: "presencial",
      location: "Local a definir (exemplo)",
      responsible: "Responsável exemplo",
      organizer: "Representação discente do PPGADM/UFV",
      trainingType: "teorias-em-debate",
      program: "14h — Abertura\n14h15 — Apresentação do texto-base\n15h30 — Debate",
      certification: "Certificado de participação (exemplo)",
      workloadHours: 3,
      status: "publicado",
      isDemo: true,
    },
    {
      slug: "exemplo-oficina-escrita",
      title: "Oficina de escrita científica (exemplo)",
      description: "Atividade fictícia de demonstração.",
      categorySlug: "cursos",
      startsAt: at(14, 9),
      endsAt: at(14, 12),
      modality: "online",
      onlineUrl: "https://example.org/sala-exemplo",
      responsible: "Responsável exemplo",
      organizer: "PPGADM/UFV (exemplo)",
      registrationUrl: "https://example.org/inscricao-exemplo",
      trainingType: "escrita",
      status: "publicado",
      isDemo: true,
    },
    {
      slug: "exemplo-assembleia-discente",
      title: "Assembleia discente (exemplo)",
      description: "Reunião fictícia vinculada a uma comissão, para demonstrar o calendário próprio das comissões.",
      categorySlug: "reunioes",
      startsAt: at(5, 18),
      endsAt: at(5, 19, 30),
      modality: "hibrida",
      location: "Sala exemplo",
      commissionId: c1.id,
      status: "publicado",
      isDemo: true,
    },
    {
      slug: "exemplo-integracao",
      title: "Atividade de integração (exemplo)",
      categorySlug: "integracao",
      startsAt: at(25, 16),
      modality: "presencial",
      location: "Campus Viçosa (exemplo)",
      status: "publicado",
      isDemo: true,
    },
  ]);

  await db.insert(defenses).values([
    {
      slug: "exemplo-defesa-mestrado",
      studentName: "Discente exemplo A",
      title: "Título demonstrativo de dissertação sobre implementação de políticas públicas",
      researchLine: "estado-politicas-publicas-sociedade",
      advisor: "Docente exemplo (orientação)",
      committee: [
        { name: "Docente exemplo 1", institution: "UFV", role: "Presidente" },
        { name: "Docente exemplo 2", institution: "Instituição externa (exemplo)", role: "Membro externo" },
      ],
      kind: "defesa-mestrado",
      startsAt: at(10, 14),
      location: "Sala exemplo",
      modality: "hibrida",
      streamUrl: "https://example.org/transmissao-exemplo",
      abstract: "Resumo fictício para demonstração da página de bancas.",
      status: "aprovada",
      isDemo: true,
    },
    {
      slug: "exemplo-qualificacao-doutorado",
      studentName: "Discente exemplo B",
      title: "Título demonstrativo de tese sobre inovação no setor público",
      researchLine: "gestao-publica-inovacao-desenvolvimento",
      advisor: "Docente exemplo (orientação)",
      committee: [{ name: "Docente exemplo 3", institution: "UFV", role: "Presidente" }],
      kind: "qualificacao-doutorado",
      startsAt: at(20, 9),
      modality: "online",
      status: "aprovada",
      isDemo: true,
    },
  ]);

  await db.insert(researchGroups).values({
    slug: "grupo-exemplo",
    name: "Grupo de pesquisa (exemplo)",
    leader: "Docente exemplo",
    description: "Registro fictício para demonstrar a página de grupos. Cadastre os grupos reais (Diretório dos Grupos de Pesquisa do CNPq) pelo painel.",
    lines: ["estado-politicas-publicas-sociedade"],
    isDemo: true,
  });

  // Conta administrativa de demonstração (somente para ambiente local de testes)
  if (opts.adminPasswordFile) {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const password = crypto.randomBytes(12).toString("base64url");
    const email = "admin@exemplo.test";
    await db
      .insert(users)
      .values({ email, name: "Administração (demonstração)", passwordHash: await hashPassword(password), role: "admin" })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash: await hashPassword(password), active: true } });
    fs.mkdirSync(path.dirname(opts.adminPasswordFile), { recursive: true });
    fs.writeFileSync(opts.adminPasswordFile, `Conta de demonstração (apenas ambiente local)\nE-mail: ${email}\nSenha: ${password}\n`, { mode: 0o600 });
    log(`Conta de demonstração criada; credenciais gravadas em ${opts.adminPasswordFile}`);
  }
  log("Dados demonstrativos inseridos (marcados como 'Demonstrativo').");
}
