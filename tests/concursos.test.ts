/**
 * Módulo Concursos e Carreiras: extração de editais (HTML e PDF), classificação, compatibilidade,
 * coleta com rede simulada (página oficial + PDF, agregador), detecção de retificação/prorrogação,
 * manutenção, calendário, filtros e exportações.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { closeDatabase, createDatabase, db, setDatabaseForTests } from "@/db";
import { runMigrations } from "@/db/migrate";
import { seedBase } from "@/db/seed";
import { concursos, history, journals, sources, subscribers, type ConcursoAlertPrefs } from "@/db/schema";
import { parsePositions, positionsToText } from "@/lib/admin/form-values";
import { buildIcs } from "@/lib/calendar/ics";
import { concursoItems, getCalendarItems } from "@/lib/calendar/items";
import { alertItemsFor } from "@/lib/concursos/alerts";
import { classifyInstitution, classifyNature, isMainEditalLink, relevanceScore, sphereFor } from "@/lib/concursos/classify";
import { adminCompatLevel, evaluate, overallCompat, parseRequirement, standardCompat, standardProfile } from "@/lib/concursos/compat";
import { toCsv, toXlsx } from "@/lib/concursos/export";
import { extractConcurso, parseMoney } from "@/lib/concursos/extract";
import { parseConcursoFilters } from "@/lib/concursos/filters";
import { maintainConcursos } from "@/lib/concursos/maintenance";
import { pdfToPages } from "@/lib/concursos/pdf";
import { compatInput, searchConcursos } from "@/lib/concursos/queries";
import { parsePciListing, pciDates } from "@/lib/concursos/sources";
import { addDaysIso, todayIso } from "@/lib/dates";
import { PoliteFetcher } from "@/lib/monitor/http";
import { runMonitor } from "@/lib/monitor/runner";

const quiet = () => {};
const today = todayIso();
const br = (iso: string) => iso.split("-").reverse().join("/");

/* --------------------------------------------------------------------------------------------- */

describe("extração de dados do edital", () => {
  const doc = {
    pdf: true,
    pages: [
      "UNIVERSIDADE FEDERAL DE EXEMPLO\nEDITAL Nº 12/2027\nCONCURSO PÚBLICO PARA CARGOS TÉCNICO-ADMINISTRATIVOS\nLocal: Viçosa/MG\nQuadro de vagas: cargo de Administrador, 3 vagas, Nível de Classificação E.\nRequisitos: Curso superior de graduação em Administração, com registro no conselho.\nA remuneração inicial corresponde ao vencimento básico de R$ 4.967,04, acrescido de auxílio-alimentação.\nIncentivo à qualificação conforme a Lei nº 11.091/2005.",
      "DAS INSCRIÇÕES\nPeríodo de inscrições: de 05/01/2027 a 30/01/2027.\nTaxa de inscrição: R$ 120,00.\nPedido de isenção da taxa até 10/01/2027.\nA prova objetiva será realizada em 14/03/2027.\nJornada de 40 horas semanais. Regime Jurídico Único (Lei nº 8.112/1990).\nCadastro de reserva conforme o edital. Reserva de vagas para pessoas com deficiência e negros.",
      "ANEXO I CONTEÚDO PROGRAMÁTICO\nAdministração geral; gestão de pessoas; orçamento público.",
    ],
  };
  const x = extractConcurso(doc, "");
  it("campos principais com evidência e página", () => {
    expect(x.editalNumber).toBe("12");
    expect(x.editalYear).toBe(2027);
    expect(x.vacancies).toBe(3);
    expect(x.salaryMin).toBe(4967.04);
    expect(x.registrationStart).toBe("2027-01-05");
    expect(x.registrationEnd).toBe("2027-01-30");
    expect(x.evidence.inscricoes.page).toBe(2);
    expect(x.evidence.remuneracao.page).toBe(1);
    expect(x.feeText).toBe("R$ 120,00");
    expect(x.exemptionEnd).toBe("2027-01-10");
    expect(x.examDate).toBe("2027-03-14");
    expect(x.weeklyHours).toBe(40);
    expect(x.regime).toBe("estatutario");
    expect(x.reserveList).toBe(true);
    expect(x.quotas).toContain("pessoas com deficiência");
    expect(x.uf).toBe("MG");
    expect(x.municipality).toBe("Viçosa");
    expect(x.syllabus).toContain("gestão de pessoas");
    expect(x.positions.map((p) => p.title)).toContain("Administrador");
    expect(x.qualificationIncentive).toContain("Incentivo");
  });
  it("não inventa dados ausentes", () => {
    const y = extractConcurso({ pdf: false, pages: ["Processo seletivo. Mais informações em breve."] }, "Processo seletivo");
    expect(y.salaryMin).toBeNull();
    expect(y.registrationEnd).toBeNull();
    expect(y.vacancies).toBeNull();
    expect(y.titleRules).toEqual([]);
  });
  it("tabela de cargos sem dois-pontos (formato FGV) e local de curso de formação não vira lotação", () => {
    const t = extractConcurso(
      {
        pdf: true,
        pages: [
          "EDITAL – Nº 1/2026\n3.1. Os cargos, os requisitos de escolaridade, a remuneração inicial e o quantitativo de vagas estão estabelecidos na tabela abaixo: Cargo Nível de Escolaridade Requisitos Remuneração Inicial* Total de Vagas Auditor Nível Superior Diploma de conclusão de curso superior, em nível de graduação, devidamente registrado R$ 22.921,71 30 Analista Nível Superior Diploma de conclusão de curso superior, em nível de graduação R$ 12.735,99 116\nO Curso de Formação será realizado na cidade de São Paulo/SP.",
        ],
      },
      "Concurso público",
    );
    expect(t.editalNumber).toBe("1");
    expect([t.salaryMin, t.salaryMax]).toEqual([12735.99, 22921.71]);
    expect(t.uf).toBeNull();
    expect(t.minEducation).toBe("superior");
    // Graduação sem área especificada: não se afirma compatibilidade plena
    expect(evaluate(parseRequirement(t.requirementsText ?? ""), standardProfile("bach_adm")).level).toBe("possivel");
  });
  it("valores monetários em formato brasileiro", () => {
    expect(parseMoney("4.967,04")).toBe(4967.04);
    expect(parseMoney("12.000")).toBe(12000);
  });
  it("prorrogação substitui o fim das inscrições", () => {
    const p = extractConcurso({ pdf: false, pages: ["Período de inscrições: de 05/01/2027 a 30/01/2027. Ficam prorrogadas as inscrições até 15/02/2027."] }, "Edital 1/2027");
    expect(p.prorrogacao).toBe(true);
    expect(p.registrationEnd).toBe("2027-02-15");
  });
  it("suspensão só a partir do título ou do início do texto", () => {
    expect(extractConcurso({ pdf: false, pages: ["Fica suspenso o concurso público do Edital 4/2027."] }, "Suspensão do concurso").stageSignal).toBe("suspenso");
    expect(extractConcurso({ pdf: false, pages: [`${"Texto do edital. ".repeat(80)} O cancelamento da inscrição pode ser pedido.`] }, "Edital 4/2027").stageSignal).toBeNull();
  });
  it("tabela de títulos vira regras do simulador", () => {
    const t = extractConcurso({ pdf: false, pages: ["PROVA DE TÍTULOS\nDoutorado na área 30 pontos\nMestrado na área 20 pontos\nArtigo em periódico 2 pontos (máximo 10)"] }, "");
    expect(t.titleRules.length).toBe(3);
    expect(t.titleRules[2]).toMatchObject({ points: 2, max: 10 });
  });
  it("lê PDF página a página", async () => {
    const d = await PDFDocument.create();
    const f = await d.embedFont(StandardFonts.Helvetica);
    for (const t of ["Primeira pagina do edital", "Inscricoes ate 30/01/2027"]) d.addPage().drawText(t, { x: 40, y: 700, size: 11, font: f });
    const parsed = await pdfToPages(await d.save());
    expect(parsed.totalPages).toBe(2);
    expect(parsed.pages[1]).toContain("30/01/2027");
    expect(parsed.scanned).toBe(true); // pouco texto = tratado como digitalizado (conferência manual)
  });
});

describe("classificação", () => {
  it("tipo de instituição e esfera", () => {
    expect(classifyInstitution("Universidade Federal de Viçosa")).toBe("universidade_federal");
    expect(classifyInstitution("Instituto Federal do Sudeste de Minas Gerais")).toBe("instituto_federal");
    expect(classifyInstitution("Prefeitura Municipal de Itabira")).toBe("prefeitura");
    expect(classifyInstitution("Câmara Municipal de Serranos")).toBe("camara_municipal");
    expect(sphereFor("universidade_federal")).toBe("federal");
    expect(sphereFor("prefeitura")).toBe("municipal");
  });
  it("natureza da seleção", () => {
    expect(classifyNature("Processo seletivo para professor substituto")).toBe("professor_substituto");
    expect(classifyNature("Processo Seletivo Simplificado 02/2027")).toBe("processo_seletivo_simplificado");
    expect(classifyNature("Concurso público para técnicos")).toBe("concurso_publico");
  });
  it("relevância para Administração", () => {
    expect(relevanceScore("Concurso para Administrador").score).toBeGreaterThanOrEqual(35);
    expect(relevanceScore("Concurso para Médico Veterinário").score).toBe(0);
  });
  it("identifica o edital de abertura entre os links", () => {
    expect(isMainEditalLink("Edital de abertura", "https://x.edu.br/a.pdf")).toBe(true);
    expect(isMainEditalLink("Resultado final", "https://x.edu.br/edital-resultado.pdf")).toBe(false);
    expect(isMainEditalLink("1ª Retificação do edital", "https://x.edu.br/r.pdf")).toBe(false);
  });
});

describe("compatibilidade acadêmica", () => {
  const level = (text: string, profile: string) => evaluate(parseRequirement(text), standardProfile(profile)).level;
  it("graduação exigida em Administração", () => {
    const t = "Requisitos: graduação em Administração.";
    expect(level(t, "bach_adm")).toBe("compativel");
    expect(level(t, "bach_adm_pub")).toBe("possivel");
    expect(level(t, "grad_qualquer")).toBe("incompativel");
    expect(level(t, "ensino_medio")).toBe("incompativel");
  });
  it("mestrado em Administração não supre graduação específica em outra área", () => {
    expect(level("Requisitos: graduação em Engenharia Civil e mestrado em qualquer área.", "mestre_adm")).toBe("incompativel");
  });
  it("qualquer área de formação", () => {
    expect(level("Escolaridade: graduação em qualquer área de formação.", "grad_qualquer")).toBe("compativel");
    expect(level("Escolaridade: graduação em qualquer área de formação.", "ensino_medio")).toBe("incompativel");
  });
  it("doutorado exigido e áreas afins", () => {
    const t = "Titulação exigida: doutorado em Administração ou áreas afins.";
    expect(level(t, "doutor_adm")).toBe("compativel");
    expect(level(t, "doutor_correlata")).toBe("possivel");
    expect(level(t, "mestre_adm")).toBe("incompativel");
  });
  it("titulação superior à exigida só é compatível quando o edital admite", () => {
    const soDoutor = { medio: true, graduacao: { area: "administracao" as const, status: "concluido" as const }, doutorado: { area: "administracao" as const, status: "concluido" as const } };
    expect(evaluate(parseRequirement("Requisito: mestrado em Administração."), soDoutor).level).toBe("possivel");
    expect(evaluate(parseRequirement("Requisito: mestrado ou doutorado em Administração."), soDoutor).level).toBe("compativel");
    expect(level("Requisito: mestrado em Administração.", "doutor_adm")).toBe("compativel"); // perfil-padrão de doutor inclui o mestrado
  });
  it("titulação em andamento é sempre 'possivelmente compatível'", () => {
    const r = evaluate(parseRequirement("Requisito: doutorado em Administração."), { medio: true, graduacao: { area: "administracao", status: "concluido" }, doutorado: { area: "administracao", status: "andamento" } });
    expect(r.level).toBe("possivel");
    expect(r.reasons.join(" ")).toMatch(/andamento/);
  });
  it("sem requisitos localizados => possível, com aviso", () => {
    const r = evaluate(parseRequirement(""), standardProfile("bach_adm"));
    expect(r.level).toBe("possivel");
    expect(r.reasons[0]).toMatch(/não localizados/);
  });
  it("evidência do cargo na análise por perfil", () => {
    const c = { positions: [{ title: "Administrador", requiredDegree: "Curso superior em Administração", requirementsPage: 4 }], requirementsText: null, minEducation: "superior", evidence: null };
    const r = standardCompat(c).bach_adm;
    expect(r.level).toBe("compativel");
    expect(r.evidence).toMatchObject({ page: 4 });
    expect(adminCompatLevel({ ...c, title: "Concurso" })).toBe("compativel");
  });
  it("cargo sem relação com a área não aparece como compatível com Administração", () => {
    expect(adminCompatLevel({ positions: [], requirementsText: "Escolaridade: Curso Superior em Medicina Veterinária.", minEducation: "superior", title: "Médico Veterinário" })).toBeNull();
  });
});

describe("agregador e formulários", () => {
  it("datas da listagem do agregador", () => {
    expect(pciDates("21/12/2026 a04/01/2027")).toEqual({ registrationStart: "2026-12-21", registrationEnd: "2027-01-04" });
    expect(pciDates("18/01 a18/02/2027")).toEqual({ registrationStart: "2027-01-18", registrationEnd: "2027-02-18" });
    expect(pciDates("Reaberto até08/01/2027")).toEqual({ registrationEnd: "2027-01-08" });
  });
  it("cargos editados no painel (ida e volta)", () => {
    const r = parsePositions("cargo: Administrador\nvagas: 2\nsalario: 4.967,04\n---\ncargo: Assistente em Administração\nescolaridade: medio");
    expect(r.error).toBeNull();
    expect(r.list).toEqual([
      { title: "Administrador", vacancies: 2, salaryBase: 4967.04 },
      { title: "Assistente em Administração", education: "medio" },
    ]);
    expect(parsePositions(positionsToText(r.list)).list).toEqual(r.list);
    expect(parsePositions("vagas: 2").error).toMatch(/cargo/);
  });
  it("filtros a partir da URL", () => {
    const f = parseConcursoFilters({ uf: ["MG", "XX"], perfil: "mestre_adm", ordem: "remuneracao", de: "1" });
    expect(f.uf).toEqual(["MG"]);
    expect(f.perfil).toBe("mestre_adm");
    expect(f.ordem).toBe("remuneracao");
    expect(f.de).toBe(true);
    expect(parseConcursoFilters({ perfil: "inexistente" }).perfil).toBeUndefined();
  });
  it("ICS com lembretes configuráveis", () => {
    const ics = buildIcs(
      [{ uid: "concurso-fim-1", kind: "concurso", id: 1, title: "Encerramento", category: "concursos", start: "2027-01-30T03:00:00.000Z", end: null, allDay: true, location: null, modality: null, responsible: null, organizer: null, description: null, url: "/concursos/x", externalUrl: null, registrationUrl: null, isDeadline: true, isDemo: false }],
      { name: "t", siteUrl: "https://exemplo.org", alarmDays: [7, 1] },
    );
    expect(ics).toContain("TRIGGER:-P7D");
    expect(ics).toContain("TRIGGER:-P1D");
  });
});

/* ------------------------------------ integração ------------------------------------------- */

let main: ReturnType<typeof createDatabase>;
beforeAll(async () => {
  main = createDatabase("pglite:memory");
  setDatabaseForTests(main);
  await runMigrations();
  await seedBase(quiet);
  await db.update(journals).set({ lastEnrichedAt: new Date() });
  await db.update(sources).set({ active: false }); // nenhuma fonte real é consultada
});
afterAll(async () => {
  await closeDatabase();
});

type Page = { status?: number; body: string | Uint8Array; type?: string };
function fakeNet(pages: Record<string, Page>, log: string[] = []) {
  const impl = (async (input: string | URL) => {
    const url = String(input);
    log.push(url);
    const p = pages[url];
    if (!p) return new Response("não encontrado", { status: 404 });
    return new Response(p.body as BodyInit, { status: p.status ?? 200, headers: { "content-type": p.type ?? "text/html; charset=utf-8" } });
  }) as typeof fetch;
  return new PoliteFetcher({ minIntervalMs: 0, fetchImpl: impl });
}

async function editalPdf(lines: string[][]) {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  for (const page of lines) {
    const p = d.addPage();
    page.forEach((t, i) => p.drawText(t, { x: 40, y: 760 - i * 16, size: 10, font: f }));
  }
  return d.save();
}

describe("coleta de concursos (rede simulada)", () => {
  const start = addDaysIso(today, 5);
  const end = addDaysIso(today, 30);
  const extended = addDaysIso(today, 45);
  const exam = addDaysIso(today, 60);
  const BASE = "https://concursos.exemplo.edu.br";
  const listing = `<html><body><main><h1>Concursos</h1><ul><li><a href="${BASE}/edital-03/">Edital 03/${start.slice(0, 4)}</a></li><li><a href="${BASE}/contatos/">Contatos</a></li></ul></main></body></html>`;
  const item = (extra = "") =>
    `<html><head><title>Concursos</title></head><body><main><h1>Concursos</h1><p>Concurso público para técnico-administrativos em educação da Universidade Federal de Exemplo.</p><p><a href="${BASE}/files/edital-03.pdf">Edital de abertura</a></p><p><a href="${BASE}/inscricao">Página de inscrição</a></p>${extra}</main></body></html>`;
  const pdfLines = (prorroga = false) => [
    [
      "UNIVERSIDADE FEDERAL DE EXEMPLO",
      `EDITAL No 3/${start.slice(0, 4)}`,
      "CONCURSO PUBLICO PARA CARGOS DA CARREIRA TECNICO-ADMINISTRATIVA",
      "Campus Viçosa/MG",
      "Quadro de vagas: cargo de Administrador, 2 vagas, Nivel de Classificacao E.",
      "Requisitos: Curso superior de graduacao em Administracao.",
      "A remuneracao inicial corresponde ao vencimento basico de R$ 4.967,04.",
    ],
    [
      `Periodo de inscricoes: de ${br(start)} a ${br(end)}.`,
      ...(prorroga ? [`Ficam prorrogadas as inscricoes ate ${br(extended)}.`] : []),
      "Taxa de inscricao: R$ 120,00.",
      `A prova objetiva sera realizada em ${br(exam)}.`,
    ],
  ];
  let sourceId = 0;
  let concursoId = 0;

  it("lê a página oficial, baixa o PDF e cria o concurso para conferência", async () => {
    const [s] = await db.insert(sources).values({ name: "Teste — concursos oficiais", kind: "html", url: `${BASE}/abertos/`, target: "concursos", official: true, mode: "listing", active: true }).returning();
    sourceId = s.id;
    const log: string[] = [];
    const fetcher = fakeNet(
      {
        [`${BASE}/abertos/`]: { body: listing },
        [`${BASE}/edital-03/`]: { body: item() },
        [`${BASE}/files/edital-03.pdf`]: { body: await editalPdf(pdfLines()), type: "application/pdf" },
      },
      log,
    );
    const r = await runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher, log: quiet });
    expect(r.itemsNew).toBe(1);
    expect(log).not.toContain(`${BASE}/contatos/`); // links de navegação não são seguidos
    const [c] = await db.select().from(concursos).where(eq(concursos.sourceId, sourceId));
    concursoId = c.id;
    expect(c.status).toBe("pendente_revisao");
    expect(c.confirmedOfficial).toBe(true);
    expect(c.institution).toMatch(/Universidade Federal de Exemplo/i);
    expect(c.institutionType).toBe("universidade_federal");
    expect(c.sphere).toBe("federal");
    expect(c.editalNumber).toBe("3");
    expect(c.vacancies).toBe(2);
    expect(c.salaryMin).toBe(4967.04);
    expect(c.registrationStart).toBe(start);
    expect(c.registrationEnd).toBe(end);
    expect(c.examDate).toBe(exam);
    expect(c.uf).toBe("MG");
    expect(c.editalUrl).toBe(`${BASE}/files/edital-03.pdf`);
    expect(c.registrationUrl).toBe(`${BASE}/inscricao`);
    expect(c.evidence.fields?.inscricoes?.page).toBe(2);
    expect(c.evidence.pageCount).toBe(2);
    expect(overallCompat(compatInput(c), standardProfile("bach_adm")).level).toBe("compativel");
    // Pendente não aparece ao público nem no calendário
    expect((await searchConcursos({ situacao: "todas" })).some((x) => x.id === c.id)).toBe(false);
  });

  it("depois de publicado aparece na lista, nos filtros e no calendário", async () => {
    await db.update(concursos).set({ status: "publicado", approvedAt: new Date() }).where(eq(concursos.id, concursoId));
    const list = await searchConcursos({ uf: ["MG"], perfil: "bach_adm" });
    expect(list.map((x) => x.id)).toContain(concursoId);
    expect(list.find((x) => x.id === concursoId)!.profileLevel).toBe("compativel");
    expect((await searchConcursos({ uf: ["SP"] })).some((x) => x.id === concursoId)).toBe(false);
    expect((await searchConcursos({ perfil: "ensino_medio" })).some((x) => x.id === concursoId)).toBe(false);
    const cal = await getCalendarItems({ from: today, to: addDaysIso(today, 90), categories: ["concursos"] });
    expect(cal.map((i) => i.uid)).toEqual(expect.arrayContaining([`concurso-fim-${concursoId}`, `concurso-prova-${concursoId}`, `concurso-abre-${concursoId}`]));
  });

  it("detecta retificação e prorrogação oficiais e registra o histórico", async () => {
    const fetcher = fakeNet({
      [`${BASE}/abertos/`]: { body: listing },
      [`${BASE}/edital-03/`]: { body: item(`<p><a href="${BASE}/files/retificacao-1.pdf">1ª Retificação do edital</a></p>`) },
      [`${BASE}/files/edital-03.pdf`]: { body: await editalPdf(pdfLines(true)), type: "application/pdf" },
    });
    await runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher, log: quiet });
    const [c] = await db.select().from(concursos).where(eq(concursos.id, concursoId));
    expect(c.registrationEnd).toBe(extended);
    expect(c.rectifications.map((r) => r.url)).toContain(`${BASE}/files/retificacao-1.pdf`);
    const h = await db.select().from(history).where(and(eq(history.entity, "concurso"), eq(history.entityId, concursoId)));
    expect(h.map((x) => x.changeType)).toEqual(expect.arrayContaining(["criada", "prazo_alterado", "retificacao"]));
    // Não duplica
    expect((await db.select().from(concursos).where(eq(concursos.sourceId, sourceId))).length).toBe(1);
  });

  it("campos corrigidos pela equipe não são sobrescritos", async () => {
    await db.update(concursos).set({ salaryMin: 5000, lockedFields: ["salaryMin"] }).where(eq(concursos.id, concursoId));
    const fetcher = fakeNet({
      [`${BASE}/abertos/`]: { body: listing },
      [`${BASE}/edital-03/`]: { body: item() },
      [`${BASE}/files/edital-03.pdf`]: { body: await editalPdf(pdfLines(true)), type: "application/pdf" },
    });
    await runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher, log: quiet });
    const [c] = await db.select().from(concursos).where(eq(concursos.id, concursoId));
    expect(c.salaryMin).toBe(5000);
  });

  it("agregador: só descoberta, marcado como não confirmado", async () => {
    const PCI = "https://www.pciconcursos.com.br/concursos/";
    const html = `<html><body><h2>MINAS GERAIS</h2><div class="na"><div class="ca"><a href="https://www.pciconcursos.com.br/noticias/camara-teste" title="Câmara de Teste - MG abre concurso para Analista Administrativo">Câmara de Teste</a></div><div class="cd">2 vagas até R$ 3.500,00<br><span>Analista Administrativo<br><span>Superior</span></span></div><div class="ce"><span>${br(start)} a ${br(end)}</span></div></div>
      <div class="na"><div class="ca"><a href="https://www.pciconcursos.com.br/noticias/hospital-x" title="Hospital X - MG abre seleção para Enfermeiro">Hospital X</a></div><div class="cd">1 vaga<br><span>Enfermeiro</span></div><div class="ce"><span>${br(end)}</span></div></div></body></html>`;
    expect(parsePciListing(html)[0]).toMatchObject({ institution: "Câmara de Teste", uf: "MG" });
    const [s] = await db.insert(sources).values({ name: "Teste PCI", kind: "pci", url: PCI, target: "concursos", official: false, active: true }).returning();
    const log: string[] = [];
    const fetcher = fakeNet(
      {
        [PCI]: { body: html },
        "https://www.pciconcursos.com.br/noticias/camara-teste": { body: "<html><body><main><h1>Câmara de Teste - MG abre concurso para Analista Administrativo</h1><p>Requisito: nível superior em Administração.</p></main></body></html>" },
      },
      log,
    );
    await runMonitor({ trigger: "teste", sourceIds: [s.id], fetcher, log: quiet });
    const rows = await db.select().from(concursos).where(eq(concursos.sourceId, s.id));
    expect(rows.length).toBe(1); // o cargo sem relação com a área não entra
    expect(rows[0].confirmedOfficial).toBe(false);
    expect(rows[0].status).toBe("pendente_revisao");
    expect(rows[0].officialUrl).toBeNull();
    expect(rows[0].registrationEnd).toBe(end);
    expect(rows[0].reviewReasons.join(" ")).toMatch(/agregador/);
    expect(log.some((u) => u.endsWith(".pdf"))).toBe(false);
  });

  it("manutenção encerra e arquiva", async () => {
    const [old] = await db
      .insert(concursos)
      .values({ slug: "antigo-teste", fingerprint: "fp-antigo", title: "Seleção antiga", institution: "Prefeitura de Teste", status: "publicado", stage: "edital_publicado", registrationEnd: addDaysIso(today, -2) })
      .returning();
    const [older] = await db
      .insert(concursos)
      .values({ slug: "muito-antigo-teste", fingerprint: "fp-muito", title: "Seleção muito antiga", institution: "Prefeitura de Teste 2", status: "publicado", stage: "encerrado", registrationEnd: addDaysIso(today, -90) })
      .returning();
    await maintainConcursos(null);
    const [a] = await db.select().from(concursos).where(eq(concursos.id, old.id));
    const [b] = await db.select().from(concursos).where(eq(concursos.id, older.id));
    expect(a.stage).toBe("encerrado");
    expect(b.status).toBe("arquivado");
    expect((await searchConcursos({ situacao: "arquivados" })).map((x) => x.id)).toContain(older.id);
    expect((await searchConcursos({})).some((x) => x.id === old.id)).toBe(false);
  });

  it("alertas pessoais: retificação de concurso acompanhado e novo compatível", async () => {
    const [c] = await db.select().from(concursos).where(eq(concursos.id, concursoId));
    const prefs: ConcursoAlertPrefs = { enabled: true, profile: "bach_adm", states: ["MG"], federalEducation: true, followed: [concursoId], notify: { novos: true, retificacoes: true, prorrogacoes: true, isencao: true, encerramento: true }, alertDays: 3 };
    const items = alertItemsFor(prefs, { published: [c], changes: [{ entityId: concursoId, changeType: "retificacao", note: "1 retificação" }], since: new Date(0), today });
    expect(items.map((i) => i.kind)).toContain("Retificação publicada");
    const other = alertItemsFor({ ...prefs, followed: [] }, { published: [c], changes: [], since: new Date(0), today });
    expect(other.map((i) => i.kind)).toContain("Novo concurso");
    expect(alertItemsFor({ ...prefs, followed: [], states: ["SP"] }, { published: [c], changes: [], since: new Date(0), today })).toEqual([]);
    // preferências guardadas no JSON do inscrito, sem migração
    const [sub] = await db.insert(subscribers).values({ email: "alerta@exemplo.org", token: "tok-alerta", consentAt: new Date(), interests: { areas: [], categories: [], lines: [], concursos: prefs } }).returning();
    expect(sub.interests.concursos?.followed).toEqual([concursoId]);
  });

  it("exportações CSV e Excel", async () => {
    const rows = await searchConcursos({ situacao: "todas" });
    const csv = toCsv(rows, "https://exemplo.org");
    expect(csv).toContain("Universidade Federal de Exemplo");
    const x = toXlsx(rows, "https://exemplo.org");
    expect([x[0], x[1]]).toEqual([0x50, 0x4b]); // ZIP
    expect(new TextDecoder().decode(x)).toContain("xl/worksheets/sheet1.xml");
    const c = rows.find((r) => r.id === concursoId)!;
    expect(concursoItems(c).length).toBeGreaterThanOrEqual(3);
  });
});
