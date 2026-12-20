/** Coleta em páginas de bancas e listagens oficiais: estruturas reais (Cotec, Access, Quadrix, UFOP, UFJF, IF Sudeste MG). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDatabase, createDatabase, db, setDatabaseForTests } from "@/db";
import { runMigrations } from "@/db/migrate";
import { seedBase } from "@/db/seed";
import { concursos, sources } from "@/db/schema";
import { isMainEditalLink, isRectificationLink } from "@/lib/concursos/classify";
import { extractConcurso } from "@/lib/concursos/extract";
import { institutionOnOrganizerPage, readListing, teachingArea, yearFolder } from "@/lib/concursos/listing";
import { processConcursoCandidate } from "@/lib/concursos/pipeline";
import { getConcursoBySlug, loadOpportunities } from "@/lib/concursos/queries";
import { addDaysIso, todayIso } from "@/lib/dates";
import { PoliteFetcher } from "@/lib/monitor/http";

const today = todayIso();
const br = (iso: string) => iso.split("-").reverse().join("/");
const year = today.slice(0, 4);
const opts = { year: 2026, max: 12 };

describe("listagens", () => {
  it("em plataformas de banca, só as páginas individuais são abertas", () => {
    const r = readListing(
      [
        { text: "Início", href: "https://concursos.access.org.br/" },
        { text: "Novos Concursos", href: "https://concursos.access.org.br/index/7/" },
        { text: "", href: "https://concursos.access.org.br/informacoes/172/" },
        { text: "707 Quantidade de Vagas ( 7 IMEDIATAS + 700 CR )", href: "https://concursos.access.org.br/informacoes/172/" },
      ],
      "https://concursos.access.org.br/index/abertos/",
      opts,
    );
    expect(r.items).toEqual([{ title: "", link: "https://concursos.access.org.br/informacoes/172/" }]);
  });

  it("pastas por ano: abre só a atual e nunca as trata como concurso", () => {
    expect([yearFolder("2026"), yearFolder("– Editais 2025"), yearFolder("Ano 2026"), yearFolder("Edital 12/2026")]).toEqual([2026, 2025, 2026, null]);
    const base = "https://www2.ufjf.br/concursos/selecao/";
    const r = readListing([{ text: "Concurso Público TAE", href: "https://www2.ufjf.br/concursos/taes/" }, { text: "Ano 2026", href: `${base}ano-2026/` }, { text: "Ano 2025", href: `${base}ano-2025/` }], base, opts);
    expect(r).toMatchObject({ items: [], folders: [`${base}ano-2026/`] });
  });

  it("paginação e arquivos para baixar não são oportunidades", () => {
    const base = "https://www.ifsudestemg.edu.br/editais/concurso/2026";
    const r = readListing([{ text: "2", href: `${base}?b_start:int=20` }, { text: "Edital 9/2026", href: `${base}/edital-9` }, { text: "Edital 3/2026 (PDF)", href: "https://concursos.ufopa.edu.br/publicacoes/5/download/" }], base, opts);
    expect(r.items.map((i) => i.link)).toEqual([`${base}/edital-9`]);
    expect(r.nextPage).toBe(`${base}?b_start:int=20`);
  });
});

describe("leitura", () => {
  it("instituição, área, edital e vagas", () => {
    expect(institutionOnOrganizerPage("COTEC - FADENOR", "Concursos\nConcurso Público\nPrefeitura Municipal de Patis/MG\nInscrições de\n18/12/2026 a")).toBe("Prefeitura Municipal de Patis");
    expect(institutionOnOrganizerPage("Conselho Regional de Enfermagem de São Paulo (COREN-SP)", "Voltar")).toBe("Conselho Regional de Enfermagem de São Paulo (COREN-SP)");
    expect(institutionOnOrganizerPage("Instituto ACCESS", "Fale Conosco")).toBeNull();
    expect(teachingArea("2026/13: Professor Substituto - Área: Matemática", "")).toBe("Matemática");
    expect(extractConcurso({ pages: [""], pdf: false }, "EDITAL PROGEP 42/2026")).toMatchObject({ editalNumber: "42", editalYear: 2026 });
    expect(extractConcurso({ pages: [""], pdf: false }, "2026/13: Professor Substituto")).toMatchObject({ editalNumber: "13", editalYear: 2026 });
    expect(extractConcurso({ pages: ["Edital nº 01/2026\n707\nQuantidade de Vagas\n( 7 IMEDIATAS\n+ 700 CR"], pdf: false }, "").vacancies).toBe(7);
    expect(extractConcurso({ pages: ["Edital nº 01/2026 Vagas: consulte"], pdf: false }, "").vacancies).toBeNull();
  });

  it("datas de divulgação não são confundidas com a prova nem com o prazo de isenção", () => {
    const x = extractConcurso({ pages: ["Edital: Nº 1/2026 - DPDF\nResultado do pedido de isenção: 28/12/2026\nPedido de isenção: de 14/12/2026 a 16/12/2026. Recursos 30/12/2026\nDivulgação dos locais e horários (prova objetiva): 02/03/2027\nRealização da prova objetiva: 07/03/2027"], pdf: false }, "");
    expect(x).toMatchObject({ editalNumber: "1", editalYear: 2026, exemptionEnd: "2026-12-16", examDate: "2027-03-07" });
  });

  it("edital republicado é o edital, não uma retificação", () => {
    expect(isMainEditalLink("EDITAL (Conforme a 2ª Retificação)", "https://x.br/a.pdf")).toBe(true);
    expect(isRectificationLink("ANEXO II (Conforme a 2ª Retificação)")).toBe(false);
    expect(isRectificationLink("2ª RETIFICAÇÃO")).toBe(true);
  });
});

describe("tela antirrobô", () => {
  it("é registrada como bloqueio e o site não recebe novas requisições na mesma execução", async () => {
    let hits = 0;
    const f = new PoliteFetcher({ minIntervalMs: 0, respectRobots: false, fetchImpl: (async () => (hits++, new Response("<title>Radware Captcha Page</title> made us think that you are a bot", { status: 200, headers: { "content-type": "text/html" } }))) as typeof fetch });
    await expect(f.get("https://x.edu.br/edital/1")).rejects.toThrow(/verificação humana/);
    await expect(f.get("https://x.edu.br/edital/2")).rejects.toThrow(/verificação humana/);
    expect(hits).toBe(1);
  });
});

describe("registro", () => {
  let source: typeof sources.$inferSelect;
  const fetcher = new PoliteFetcher({ minIntervalMs: 0, fetchImpl: (async () => new Response("", { status: 404 })) as typeof fetch });
  const page = (org: string, start: string, end: string) =>
    `<html><head><title>COTEC - FADENOR</title></head><body><div><p>Concursos</p><p>Concurso Público</p><p>${org}</p><p>Inscrições de</p><p>${br(start)} a</p><p>${br(end)}</p><p>Edital: 01/${year}</p><p>Cargo de Administrador: graduação em Administração.</p></div></body></html>`;
  const run = (url: string, html: string, titleHint = "") => processConcursoCandidate({ url, titleHint, html, source }, { fetcher, runId: null, minRelevance: 20 });

  beforeAll(async () => {
    setDatabaseForTests(createDatabase("pglite:memory"));
    await runMigrations();
    await seedBase(() => {});
    [source] = await db.select().from(sources).where(eq(sources.url, "https://cotec.fadenor.com.br/"));
  });
  afterAll(closeDatabase);

  it("dois órgãos com o mesmo número de edital na mesma banca são dois concursos", async () => {
    const a = await run("https://cotec.fadenor.com.br/informacoes/35/", page("Prefeitura Municipal de Patis/MG", today, addDaysIso(today, 20)));
    const b = await run("https://cotec.fadenor.com.br/informacoes/37/", page("Câmara Municipal de Juvenília/MG", today, addDaysIso(today, 30)));
    expect([a.created, b.created]).toEqual([true, true]);
    const rows = await db.select().from(concursos).orderBy(concursos.id);
    expect(rows.map((r) => r.institution)).toEqual(["Prefeitura Municipal de Patis", "Câmara Municipal de Juvenília"]);
    expect(rows.every((r) => r.uf === "MG" && r.status === "pendente_revisao")).toBe(true);
    // a segunda leitura não altera nada
    expect(await run("https://cotec.fadenor.com.br/informacoes/35/", page("Prefeitura Municipal de Patis/MG", today, addDaysIso(today, 20)))).toMatchObject({ created: false, updated: false, id: rows[0].id });
  });

  it("menu, ano e docência em outra área são ignorados", async () => {
    const menu = "<html><head><title>Concursos</title></head><body><main><h1>Concurso Público Docente</h1><p>Administração e gestão pública</p></main></body></html>";
    expect((await run("https://www2.ufjf.br/concursos/docente/", menu, "Concurso Público Docente")).skipped).toBe("sem dados de edital");
    expect((await run("https://www2.ufjf.br/concursos/2026/", menu, "2026")).skipped).toBe("página de menu");
    expect((await run("https://www.ifsudestemg.edu.br/e/1", menu, "2026/13: Professor Substituto - Área: Matemática")).skipped).toBe("docência em outra área");
  });

  it("pendente arquivado por vencimento não aparece ao público", async () => {
    const [c] = await db.update(concursos).set({ status: "arquivado" }).where(eq(concursos.institution, "Prefeitura Municipal de Patis")).returning();
    expect(await loadOpportunities()).toHaveLength(0);
    expect(await getConcursoBySlug(c.slug)).toBeFalsy();
    await db.update(concursos).set({ approvedAt: new Date() }).where(eq(concursos.id, c.id));
    expect((await loadOpportunities()).length).toBeGreaterThan(0);
  });
});
