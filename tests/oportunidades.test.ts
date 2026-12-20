/**
 * Concursos e carreiras por cargo: importação do arquivo inicial (12 cargos e 120 vagas imediatas),
 * repetição sem duplicar, abas, filtros, indicadores, calendário, exportação e reverificação automática.
 */
import { readFileSync } from "node:fs";
import Papa from "papaparse";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { closeDatabase, createDatabase, db, setDatabaseForTests } from "@/db";
import { runMigrations } from "@/db/migrate";
import { seedBase } from "@/db/seed";
import { concursos, history, journals, monitorErrors, monitorRuns, sources } from "@/db/schema";
import { GET as apiConcursos } from "@/app/api/concursos/route";
import { getCalendarItems } from "@/lib/calendar/items";
import { opportunitiesCsv } from "@/lib/concursos/export";
import { filtersQuery, parseOpportunityFilters } from "@/lib/concursos/filters";
import { sameEdital, samePosition } from "@/lib/concursos/identity";
import { applyImport, CSV_COLUMNS, importTotals, parseImport, planImport } from "@/lib/concursos/import";
import { badgesFor, filterOpportunities, homeHighlights, indicators, inTab, phaseOf, sortOpportunities } from "@/lib/concursos/opportunities";
import { loadOpportunities } from "@/lib/concursos/queries";
import { watchConcursos } from "@/lib/concursos/watch";
import { addDaysIso, todayIso } from "@/lib/dates";
import { PoliteFetcher } from "@/lib/monitor/http";
import { runMonitor } from "@/lib/monitor/runner";

const ORIGINAL = readFileSync("tests/fixtures/concursos-2026-12-19-original.json", "utf8");
const AMPLIADO = readFileSync("content/concursos/2026-12-19.json", "utf8");
const DAY = new Date("2026-12-19T15:00:00Z");

let main: ReturnType<typeof createDatabase>;
beforeAll(async () => {
  main = createDatabase("pglite:memory");
  setDatabaseForTests(main);
  await runMigrations();
  await seedBase(() => {});
  await db.update(journals).set({ lastEnrichedAt: new Date() });
  await db.update(sources).set({ active: false });
});
afterAll(async () => {
  await closeDatabase();
});

const run = async (sp: Record<string, string>) => sortOpportunities(filterOpportunities(await loadOpportunities(DAY), parseOpportunityFilters(sp), DAY), "prazo");
const titles = async (sp: Record<string, string>) => (await run(sp)).map((o) => `${o.c.institutionAcronym ?? o.c.institution}: ${o.p.title}`);

describe("importação", () => {
  it("o arquivo inicial tem 5 editais, 12 cargos e 120 vagas imediatas", () => {
    const p = parseImport(ORIGINAL, "x.json");
    expect(p.errors).toEqual([]);
    expect(importTotals(p.editais)).toEqual({ editais: 5, cargos: 12, vagasImediatas: 120 });
  });

  it("a prévia não grava; a importação cria os registros para conferência", async () => {
    const p = parseImport(ORIGINAL, "x.json");
    const plan = await planImport(p);
    expect(plan.map((x) => x.action)).toEqual(Array(5).fill("criar"));
    expect(await db.select().from(concursos)).toHaveLength(0);
    const r = await applyImport(p, { origin: "x.json", now: DAY });
    expect(r).toMatchObject({ created: 5, positionsAdded: 12 });
    const rows = await db.select().from(concursos);
    expect(rows.every((c) => c.status === "pendente_revisao" && !c.confirmedOfficial)).toBe(true);
    expect(await loadOpportunities(DAY)).toHaveLength(0); // nada público antes da aprovação
  });

  it("publicar o mesmo arquivo aprova os pendentes sem duplicar", async () => {
    const p = parseImport(ORIGINAL, "x.json");
    expect(await applyImport(p, { origin: "x.json", publish: true, now: DAY })).toMatchObject({ created: 0, updated: 5, positionsAdded: 0 });
    expect(await applyImport(p, { origin: "x.json", publish: true, now: DAY })).toMatchObject({ created: 0, updated: 0, unchanged: 5 });
    const ops = await loadOpportunities(DAY);
    expect(ops).toHaveLength(12);
    // UDESC só abre em 04/01/2027: 119 vagas em editais já abertos e 120 no total
    expect(ops.reduce((s, o) => s + (o.vacancies ?? 0), 0)).toBe(120);
    expect(indicators(ops, DAY)).toMatchObject({ editaisAbertos: 4, vagasImediatas: 119 });
  });

  it("o arquivo ampliado completa os registros existentes e acrescenta os novos editais", async () => {
    const p = parseImport(AMPLIADO, "content.json");
    expect(p.errors).toEqual([]);
    const r = await applyImport(p, { origin: "content.json", publish: true, now: DAY });
    expect(r.created).toBe(p.editais.length - 5);
    expect(r.conflicts).toBe(0);
    const [sl] = await db.select().from(concursos).where(eq(concursos.municipality, "Santa Luzia"));
    expect(sl.vacancies).toBe(70);
    expect(sl.positions).toHaveLength(4);
    expect(sl.rectifications.length).toBeGreaterThanOrEqual(3);
    expect(sl.organizer).toBe("Cotec/Fadenor");
    const ops = await loadOpportunities(DAY);
    const t = importTotals(p.editais);
    expect(ops.filter((o) => o.phase !== "prevista").reduce((s, o) => s + (o.vacancies ?? 0), 0)).toBe(t.vagasImediatas);
  });

  it("divergência com dado gravado vira conferência, sem sobrescrever", async () => {
    const j = JSON.parse(ORIGINAL);
    j.editais = [j.editais[1]];
    j.editais[0].fim = "2027-01-20";
    j.editais[0].cargos[0].vagasImediatas = 99;
    const r = await applyImport(parseImport(JSON.stringify(j)), { origin: "divergente.json", now: DAY });
    expect(r).toMatchObject({ created: 0, updated: 1, conflicts: 2 });
    const [sl] = await db.select().from(concursos).where(eq(concursos.municipality, "Santa Luzia"));
    expect(sl.registrationEnd).toBe("2027-01-15");
    expect(sl.vacancies).toBe(70);
    expect(sl.pendingChanges?.registrationEnd).toMatchObject({ new: "2027-01-20" });
    expect(await applyImport(parseImport(JSON.stringify(j)), { origin: "divergente.json", now: DAY })).toMatchObject({ unchanged: 1 });
    await db.update(concursos).set({ pendingChanges: {}, reviewReasons: [] }).where(eq(concursos.id, sl.id));
  });

  it("CSV com uma linha por cargo e erros apontados", () => {
    const row = { instituicao: "Prefeitura de Exemplo", edital: "7/2027", local: "Ubá/MG", inicio: "02/01/2027", fim: "30/01/2027", taxa: "R$ 90,00", vencimentoBase: "3.809,85" };
    const csv = Papa.unparse({ fields: CSV_COLUMNS, data: [{ ...row, cargo: "Administrador", codigo: "1", requisitos: "Graduação em Administração", vagasImediatas: "2" }, { ...row, cargo: "Assistente", codigo: "2", requisitos: "Ensino médio", somenteCR: "sim" }, { ...row, cargo: "Assistente", codigo: "2", requisitos: "Ensino médio", somenteCR: "sim" }] }, { delimiter: ";" });
    const p = parseImport(csv, "a.csv");
    expect(p.errors).toEqual([]);
    expect(p.duplicates).toBe(1);
    expect(importTotals(p.editais)).toEqual({ editais: 1, cargos: 2, vagasImediatas: 2 });
    expect(p.editais[0]).toMatchObject({ municipality: "Ubá", uf: "MG", registrationStart: "2027-01-02", registrationEnd: "2027-01-30" });
    expect(p.editais[0].positions[0]).toMatchObject({ salaryBase: 3809.85, fee: 90 });
    expect(p.editais[0].positions[1]).toMatchObject({ vacancies: 0, reserve: true });
    expect(parseImport("a;b\n1;2", "x.csv").errors[0]).toMatch(/Colunas obrigatórias/);
    expect(parseImport("{", "x.json").errors[0]).toMatch(/JSON inválido/);
    expect(parseImport('{"editais":[{"instituicao":"X","fim":"31/02/2027","cargos":[]}]}').errors.length).toBe(2);
  });

  it("identidade do edital e do cargo", () => {
    expect(sameEdital({ institution: "Prefeitura Municipal de Santa Luzia - MG", editalNumber: "1", editalYear: 2026 }, { institution: "Prefeitura de Santa Luzia", editalNumber: "01", editalYear: 2026, uf: "MG" })).toBe(true);
    expect(sameEdital({ institution: "Prefeitura de Santa Luzia", editalNumber: "1", uf: "PB" }, { institution: "Prefeitura de Santa Luzia", editalNumber: "1", uf: "MG" })).toBe(false);
    expect(sameEdital({ institution: "Instituto Federal Fluminense", editalNumber: "52", editalYear: 2026 }, { institution: "Instituto Federal Fluminense", editalNumber: "53", editalYear: 2026 })).toBe(false);
    expect(samePosition({ title: "Analista", code: "01" }, { title: "Analista", code: "1" })).toBe(true);
    expect(samePosition({ title: "Professor", location: "Viçosa" }, { title: "Professor", location: "Ubá" })).toBe(false);
  });
});

describe("abas, filtros e indicadores", () => {
  it("abas", async () => {
    expect((await run({ aba: "docencia" })).every((o) => /professor/i.test(o.p.title))).toBe(true);
    const tec = await titles({ aba: "tecnicos" });
    expect(tec).toContain("IFF: Administrador");
    expect(tec).toContain("IF Sudeste MG: Assistente em Administração");
    expect(await titles({ aba: "multidisciplinares" })).toEqual(expect.arrayContaining(["Cofen: Analista Técnico", "IFF: Analista em Educação — Gestão Pública"]));
    expect((await run({ aba: "medio" })).every((o) => o.title.minimum === "medio")).toBe(true);
    expect((await run({ aba: "seletivos" })).map((o) => o.c.institutionAcronym).sort()).toEqual(["IFRJ", "IFRJ", "IFRJ", "UFOPA", "Unifesspa"]);
    expect((await run({ aba: "proximas" })).every((o) => o.c.registrationStart! > "2026-12-19")).toBe(true);
    expect(await run({ aba: "encerrados" })).toHaveLength(0);
  });

  it("previstos ficam fora da lista de inscrições", async () => {
    const all = await loadOpportunities(DAY);
    const prev = all.filter((o) => o.phase === "prevista");
    expect(prev.map((o) => o.c.institutionAcronym)).toEqual(["UFSJ"]);
    expect(prev[0].c.authorizationText).toMatch(/códigos de vaga/);
    expect(inTab(prev[0], "todos")).toBe(false);
    expect((await titles({})).some((t) => t.startsWith("UFSJ"))).toBe(false);
  });

  it("titulação exigida é diferente da que só eleva a remuneração", async () => {
    expect((await titles({ rapido: "doutorado" })).sort()).toEqual(["UDESC: Professor universitário — Gestão de Pessoas no Setor Público", "UFMA: Professor do Magistério Superior em Administração"]);
    expect((await run({ rapido: "mestrado" })).map((o) => o.c.institutionAcronym)).toEqual(["UFOPA", "UFOPA"]);
    const ebtt = (await run({ q: "EBTT" }))[0];
    expect(ebtt.title).toMatchObject({ minimum: "superior", raisesPay: true, scores: true });
  });

  it("filtros combinados", async () => {
    expect(await titles({ uf: "MG", rapido: "adm" })).toEqual(["Prefeitura de Santa Luzia: Analista Administrativo", "Prefeitura de Santa Luzia: Controlador Interno"]);
    expect(new Set((await run({ rapido: "vicosa" })).map((o) => o.c.institution))).toEqual(new Set(["Instituto Federal do Sudeste de Minas Gerais", "Prefeitura Municipal de Santana dos Montes"]));
    expect((await run({ salario: "9000" })).every((o) => o.salary! >= 9000)).toBe(true);
    expect((await run({ salario: "3000", salario_ate: "4000" })).every((o) => o.salary! >= 3000 && o.salary! <= 4000)).toBe(true);
    expect((await run({ vagas: "reserva" })).every((o) => o.reserve)).toBe(true);
    expect((await run({ vagas: "imediatas" })).every((o) => o.vacancies! > 0)).toBe(true);
    expect((await run({ jornada: "30" })).map((o) => o.p.title)).toEqual(["Agente Legislativo"]);
    expect((await run({ banca: "Quadrix" })).length).toBe(9);
    expect((await run({ regime: "celetista" })).every((o) => o.c.regime === "celetista")).toBe(true);
    expect((await run({ regiao: "sudeste", esfera: "municipal" })).every((o) => o.c.uf === "MG")).toBe(true);
    expect((await run({ inscricoes_ate: "2026-12-20" })).every((o) => o.c.registrationStart! <= "2026-12-20")).toBe(true);
    expect((await run({ instituicao: "cofen", cargo: "pessoal" })).map((o) => o.p.code)).toEqual(["403"]);
    expect(await run({ q: "inexistente zzz" })).toHaveLength(0);
  });

  it("endereços antigos continuam válidos", () => {
    expect(parseOpportunityFilters({ situacao: "previstos" }).aba).toBe("previstos");
    expect(parseOpportunityFilters({ compat: "adm", tag: "administracao" })).toMatchObject({ rapido: ["adm"], area: "administracao" });
    expect(parseOpportunityFilters({ aba: "<script>", rapido: "x,mg" })).toMatchObject({ aba: "todos", rapido: ["mg"] });
    expect(filtersQuery({ aba: "docencia", pagina: "2" }, { vista: "tabela" })).toBe("aba=docencia&vista=tabela");
  });

  it("situação e selos, inclusive o horário-limite do último dia", () => {
    const c = { stage: "edital_publicado", registrationStart: "2026-12-17", registrationEnd: "2027-01-15", registrationEndTime: "17:00" };
    expect(phaseOf(c, new Date("2027-01-15T19:59:00Z"))).toBe("aberta"); // 16h59 em Brasília
    expect(phaseOf(c, new Date("2027-01-15T20:01:00Z"))).toBe("encerrada");
    expect(phaseOf(c, new Date("2026-12-16T12:00:00Z"))).toBe("em_breve");
    expect(phaseOf({ ...c, stage: "suspenso" }, DAY)).toBe("suspensa");
    const labels = (now: string, extra = {}) => badgesFor({ c: { ...c, rectifications: [{ label: "R", url: "u" }], extended: true, confirmedOfficial: true, ...extra } as never, phase: phaseOf(c, new Date(now)), vacancies: 0, reserve: true }, new Date(now)).map((b) => b.label);
    expect(labels("2026-12-19T12:00:00Z")).toEqual(["Inscrições abertas", "Retificado", "Prorrogado", "Cadastro de reserva"]);
    expect(labels("2027-01-10T12:00:00Z")).toContain("Últimos dias");
    expect(labels("2027-01-15T12:00:00Z")[0]).toBe("Encerra hoje");
  });

  it("destaques da página inicial: um por edital, com prioridade ao perfil do programa", async () => {
    const all = await loadOpportunities(DAY);
    const h = homeHighlights(all, 5);
    expect(h).toHaveLength(5);
    expect(new Set(h.map((x) => x.o.c.id)).size).toBe(5);
    expect(h.every((x) => x.o.admLevel === "compativel")).toBe(true);
    await db.update(concursos).set({ featured: true }).where(eq(concursos.institution, "Câmara Municipal de Caxambu"));
    expect(homeHighlights(await loadOpportunities(DAY), 5)[0].o.c.institution).toBe("Câmara Municipal de Caxambu");
    await db.update(concursos).set({ featured: false });
  });

  it("calendário e exportação", async () => {
    const items = (await getCalendarItems({ from: "2026-12-01", to: "2027-04-30" })).filter((i) => i.kind === "concurso");
    const sl = items.filter((i) => i.title.includes("Santa Luzia")).map((i) => i.uid.replace(/-\d+$/, ""));
    expect(sl.sort()).toEqual(["concurso-abre", "concurso-fim", "concurso-isencao", "concurso-prova"]);
    const csv = opportunitiesCsv(await run({ uf: "MG" }), "https://exemplo.br");
    const parsed = Papa.parse<string[]>(csv.replace(/^\ufeff/, ""), { delimiter: ";" }).data;
    expect(parsed).toHaveLength((await run({ uf: "MG" })).length + 1);
    const line = parsed.find((l) => l[2] === "Analista Administrativo")!;
    expect(line[parsed[0].indexOf("Vagas imediatas")]).toBe("24");
    expect(line[parsed[0].indexOf("Vencimento básico (R$)")]).toBe("3809,85");
    const res = await apiConcursos(new Request("http://localhost/api/concursos?uf=MG&formato=csv"));
    expect(res.headers.get("content-type")).toContain("text/csv");
    const json = await (await apiConcursos(new Request("http://localhost/api/concursos?instituicao=cofen"))).json();
    expect(json.itens[0].cargos).toHaveLength(3);
  });
});

describe("reverificação automática", () => {
  const url = "https://concursos.exemplo.edu.br/edital-9/";
  const today = todayIso();
  const end = addDaysIso(today, 10);
  const later = addDaysIso(today, 25);
  const br = (iso: string) => iso.split("-").reverse().join("/");
  const page = (extra: string) =>
    `<html><head><title>Edital 9</title></head><body><main><h1>Concurso público, Edital nº 9/${today.slice(0, 4)}</h1><p>Universidade Federal de Exemplo. Acompanhe nesta página os documentos do certame para o cargo de Administrador.</p><p><a href="https://concursos.exemplo.edu.br/edital-9.pdf">Edital de abertura</a></p>${extra}</main></body></html>`;
  const net = (body: string, status = 200) =>
    new PoliteFetcher({
      minIntervalMs: 0,
      fetchImpl: (async (u: string | URL) => (String(u) === url ? new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } }) : new Response("", { status: 404 }))) as typeof fetch,
    });
  let id = 0;
  const get = async () => (await db.select().from(concursos).where(eq(concursos.id, id)))[0];
  const hist = async () => (await db.select().from(history).where(and(eq(history.entity, "concurso"), eq(history.entityId, id)))).map((h) => h.changeType);

  beforeAll(async () => {
    await db.update(concursos).set({ status: "arquivado" });
    const [c] = await db
      .insert(concursos)
      .values({ slug: "edital-9", fingerprint: "edital-9", title: "Administrador", institution: "Universidade Federal de Exemplo", institutionType: "universidade_federal", nature: "concurso_publico", careers: ["tecnico_administrativo"], stage: "edital_publicado", status: "publicado", confirmedOfficial: true, editalNumber: "9", editalYear: Number(today.slice(0, 4)), officialUrl: url, registrationStart: addDaysIso(today, -5), registrationEnd: end })
      .returning();
    id = c.id;
  });

  it("a primeira leitura guarda a referência e a data da verificação", async () => {
    const r = await watchConcursos({ fetcher: net(page("")), runId: null, maxAgeHours: 0 });
    expect(r).toMatchObject({ checked: 1, changed: 0, errors: 0 });
    const c = await get();
    expect(c.evidence.watch?.ok).toBe(true);
    expect(c.evidence.watch?.docs).toHaveLength(1);
    expect(c.lastVerifiedAt).not.toBeNull();
    // lida há pouco: não repete antes do intervalo
    expect((await watchConcursos({ fetcher: net(page("")), runId: null, maxAgeHours: 4 })).checked).toBe(0);
  });

  it("detecta retificação, documento novo e prorrogação, uma única vez", async () => {
    const body = page(
      `<p><a href="https://concursos.exemplo.edu.br/ret-1.pdf">Retificação nº 1</a></p><p><a href="https://concursos.exemplo.edu.br/cronograma.pdf">Cronograma atualizado</a></p><p>Ficam prorrogadas as inscrições até ${br(later)}.</p>`,
    );
    expect((await watchConcursos({ fetcher: net(body), runId: null, maxAgeHours: 0 })).changed).toBe(1);
    const c = await get();
    expect(c.registrationEnd).toBe(later);
    expect(c.extended).toBe(true);
    expect(c.rectifications.map((r) => r.label)).toEqual(["Retificação nº 1"]);
    expect(await hist()).toEqual(expect.arrayContaining(["retificacao", "documento_novo", "prazo_alterado"]));
    const before = (await hist()).length;
    expect((await watchConcursos({ fetcher: net(body), runId: null, maxAgeHours: 0 })).changed).toBe(0);
    expect((await hist()).length).toBe(before);
  });

  it("aviso de suspensão vai para conferência e não muda a página sozinho", async () => {
    await watchConcursos({ fetcher: net(page(`<p><a href="https://concursos.exemplo.edu.br/aviso.pdf">Aviso de suspensão do concurso</a></p>`)), runId: null, maxAgeHours: 0 });
    const c = await get();
    expect(c.stage).toBe("edital_publicado");
    expect(c.pendingChanges?.stage).toMatchObject({ new: "suspenso" });
  });

  it("falha de acesso é registrada sem alterar o concurso, e a execução completa inclui a reverificação", async () => {
    const before = await get();
    const r = await runMonitor({ trigger: "manual", fetcher: net("bloqueado", 403), log: () => {} });
    expect(r.errors).toBe(1);
    const after = await get();
    expect(after.evidence.watch).toMatchObject({ ok: false });
    expect(after.registrationEnd).toBe(before.registrationEnd);
    expect(+after.lastVerifiedAt!).toBe(+before.lastVerifiedAt!);
    expect((await db.select().from(monitorErrors).where(eq(monitorErrors.url, url))).length).toBe(1);
    const [log] = await db.select().from(monitorRuns).where(eq(monitorRuns.id, r.runId!));
    expect(log.notes).toMatch(/1 concurso\(s\) reverificado/);
  });
});
