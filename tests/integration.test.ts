/**
 * Testes de integração com PostgreSQL real (PGlite em memória) e rede simulada:
 * persistência, calendário integrado, monitoramento (deduplicação, robots.txt, trava),
 * agenda, classificação com listas importadas, retenção (LGPD), dados demonstrativos e backup.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, count, eq, sql } from "drizzle-orm";
import { closeDatabase, createDatabase, db, setDatabaseForTests } from "@/db";
import { runMigrations } from "@/db/migrate";
import { seedBase, seedDemo } from "@/db/seed";
import {
  calls,
  congresses,
  defenses,
  events,
  history,
  journals,
  loginAttempts,
  monitorErrors,
  monitorRuns,
  opportunities,
  sessions,
  sources,
  subscribers,
  suggestions,
  users,
} from "@/db/schema";
import { conversionHref } from "@/lib/admin/suggestion-convert";
import { exportAll, restoreAll } from "@/lib/backup";
import { getCalendarItems } from "@/lib/calendar/items";
import { appendImportRows, finishImport, getClassifications, startImport } from "@/lib/classification/service";
import { addDaysIso, todayIso } from "@/lib/dates";
import { clearDemoData } from "@/lib/demo";
import { processCongressPage } from "@/lib/monitor/congress";
import { PoliteFetcher } from "@/lib/monitor/http";
import { runMonitor, tick } from "@/lib/monitor/runner";
import { applyRetention } from "@/lib/retention";

const quiet = () => {};
const today = todayIso();
const nextYear = Number(today.slice(0, 4)) + 1;
let main: ReturnType<typeof createDatabase>;

beforeAll(async () => {
  main = createDatabase("pglite:memory");
  setDatabaseForTests(main);
  await runMigrations();
  await seedBase(quiet);
  // Evita acesso à rede durante os testes (enriquecimento de metadados de periódicos)
  await db.update(journals).set({ lastEnrichedAt: new Date() });
  // Nenhuma fonte real é consultada nos testes
  await db.update(sources).set({ active: false });
});

afterAll(async () => {
  await closeDatabase();
});

/** Rede simulada: mapa de URL → resposta. */
function fakeNet(pages: Record<string, { status?: number; body: string }>, log: string[] = []) {
  const impl = (async (input: string | URL) => {
    const url = String(input);
    log.push(url);
    const p = pages[url];
    if (!p) return new Response("não encontrado", { status: 404 });
    return new Response(p.body, { status: p.status ?? 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }) as typeof fetch;
  return new PoliteFetcher({ minIntervalMs: 0, fetchImpl: impl });
}

const callHtml = (deadline: string) => `<html lang="pt-BR"><head><title>Chamada de artigos — Dossiê Políticas Públicas</title></head><body><main>
  <h1>Chamada de artigos: Dossiê Políticas Públicas e Desenvolvimento Territorial</h1>
  <p>A revista convida pesquisadores a submeterem artigos para o dossiê temático.</p>
  <p>Prazo para submissão: ${deadline}.</p>
  <p>A revista não cobra taxas de submissão ou publicação.</p>
</main></body></html>`;

describe("persistência e calendário integrado", () => {
  it("só publica no calendário o que foi aprovado ou confirmado", async () => {
    const day = addDaysIso(today, 10);
    const at = new Date(`${day}T17:00:00Z`);
    await db.insert(events).values([
      { slug: "ev-publicado", title: "Seminário publicado", categorySlug: "cursos", startsAt: at, status: "publicado" },
      { slug: "ev-rascunho", title: "Seminário em rascunho", categorySlug: "cursos", startsAt: at, status: "rascunho" },
    ]);
    await db.insert(defenses).values([
      { slug: "def-aprovada", studentName: "Discente A", title: "Tese A", kind: "defesa-doutorado", startsAt: at, status: "aprovada" },
      { slug: "def-rascunho", studentName: "Discente B", title: "Tese B", kind: "defesa-mestrado", startsAt: at, status: "rascunho" },
    ]);
    await db.insert(calls).values([
      { slug: "cham-ok", titleOriginal: "Chamada confirmada", callUrl: "https://r.exemplo/1", fingerprint: "fp-1", status: "confirmada", deadline: day },
      { slug: "cham-rev", titleOriginal: "Chamada em revisão", callUrl: "https://r.exemplo/2", fingerprint: "fp-2", status: "pendente_revisao", deadline: day },
    ]);
    await db.insert(congresses).values([
      { slug: "cong-ok", name: "Congresso Confirmado", status: "confirmado", submissionDeadline: day },
      { slug: "cong-pend", name: "Congresso Pendente", status: "pendente_revisao", submissionDeadline: day },
    ]);
    await db.insert(opportunities).values([
      { slug: "op-ok", title: "Edital publicado", kind: "bolsa", status: "publicado", deadline: day, officialUrl: "https://capes.exemplo/1" },
      { slug: "op-rev", title: "Edital em revisão", kind: "bolsa", status: "pendente_revisao", deadline: day },
    ]);

    const items = await getCalendarItems({ from: today, to: addDaysIso(today, 30) });
    const titles = items.map((i) => i.title).join(" | ");
    expect(titles).toContain("Seminário publicado");
    expect(titles).toContain("Discente A");
    expect(titles).toContain("Chamada confirmada");
    expect(titles).toContain("Congresso Confirmado");
    expect(titles).toContain("Edital publicado");
    for (const hidden of ["rascunho", "Discente B", "Chamada em revisão", "Congresso Pendente", "Edital em revisão"]) expect(titles).not.toContain(hidden);
  });

  it("filtra por categoria e busca sem acento", async () => {
    const items = await getCalendarItems({ from: today, to: addDaysIso(today, 30), categories: ["cursos"], q: "SEMINARIO" });
    expect(items.map((i) => i.title)).toEqual(["Seminário publicado"]);
  });
});

describe("monitoramento de chamadas", () => {
  let journalId: number;
  let sourceId: number;
  const url = "https://revista.exemplo.br/index.php/rev/announcement/view/42";

  beforeAll(async () => {
    const [j] = await db.insert(journals).values({ title: "Revista de Teste", titleNormalized: "revista de teste", lastEnrichedAt: new Date() }).returning();
    journalId = j.id;
    const [s] = await db.insert(sources).values({ name: "Revista de Teste — aviso", kind: "html", mode: "single", url, official: true, journalId, active: true }).returning();
    sourceId = s.id;
  });

  it("registra chamada com evidências e publica quando todas as condições são atendidas", async () => {
    const fetcher = fakeNet({ [url]: { body: callHtml(`30 de abril de ${nextYear}`) } });
    const r = await runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher, useAi: false, log: quiet });
    expect(r.status).toBe("concluida");
    expect(r.itemsNew).toBe(1);
    const [c] = await db.select().from(calls).where(eq(calls.sourceId, sourceId));
    expect(c.status).toBe("confirmada");
    expect(c.deadline).toBe(`${nextYear}-04-30`);
    expect(c.journalId).toBe(journalId);
    expect(c.evidence.sourceOfficial).toBe(true);
    expect(c.evidence.deadlineSnippet).toMatch(/Prazo para submissão/);
    expect(c.apcStatus).toBe("sem_taxa");
    const [run] = await db.select().from(monitorRuns).where(eq(monitorRuns.id, r.runId!));
    expect(run.finishedAt).not.toBeNull();
  });

  it("não duplica na execução seguinte e registra alteração de prazo no histórico", async () => {
    const fetcher = fakeNet({ [url]: { body: callHtml(`15 de maio de ${nextYear}`) } });
    const r = await runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher, useAi: false, log: quiet });
    expect(r.itemsNew).toBe(0);
    const rows = await db.select().from(calls).where(eq(calls.sourceId, sourceId));
    expect(rows).toHaveLength(1);
    expect(rows[0].deadline).toBe(`${nextYear}-05-15`);
    const h = await db.select().from(history).where(and(eq(history.entity, "call"), eq(history.entityId, rows[0].id)));
    expect(h.some((x) => x.changeType === "prazo_alterado")).toBe(true);
  });

  it("chamada descartada pela equipe não volta", async () => {
    await db.update(calls).set({ status: "descartada" }).where(eq(calls.sourceId, sourceId));
    const fetcher = fakeNet({ [url]: { body: callHtml(`15 de maio de ${nextYear}`) } });
    await runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher, useAi: false, log: quiet });
    const rows = await db.select().from(calls).where(eq(calls.sourceId, sourceId));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("descartada");
  });

  it("sem prazo identificado, a chamada fica em verificação", async () => {
    const url2 = "https://revista.exemplo.br/index.php/rev/announcement/view/43";
    const [s] = await db.insert(sources).values({ name: "Sem prazo", kind: "html", mode: "single", url: url2, official: true, journalId, active: true }).returning();
    const fetcher = fakeNet({ [url2]: { body: callHtml("em breve") } });
    await runMonitor({ trigger: "teste", sourceIds: [s.id], fetcher, useAi: false, log: quiet });
    const [c] = await db.select().from(calls).where(eq(calls.sourceId, s.id));
    expect(c.status).toBe("pendente_revisao");
    expect(c.deadline).toBeNull();
    expect(c.reviewReasons.join(" ")).toMatch(/Prazo/);
  });

  it("respeita robots.txt e registra a falha", async () => {
    const blocked = "https://bloqueado.exemplo/chamada";
    const [s] = await db.insert(sources).values({ name: "Bloqueada", kind: "html", mode: "single", url: blocked, official: true, active: true }).returning();
    const net: string[] = [];
    const fetcher = fakeNet({ "https://bloqueado.exemplo/robots.txt": { body: "User-agent: *\nDisallow: /" }, [blocked]: { body: callHtml(`1 de junho de ${nextYear}`) } }, net);
    const r = await runMonitor({ trigger: "teste", sourceIds: [s.id], fetcher, useAi: false, log: quiet });
    expect(r.errors).toBe(1);
    expect(net).not.toContain(blocked);
    const [e] = await db.select().from(monitorErrors).where(eq(monitorErrors.sourceId, s.id));
    expect(e.errorType).toBe("robots");
    const [src] = await db.select().from(sources).where(eq(sources.id, s.id));
    expect(src.consecutiveFailures).toBe(1);
    await db.update(sources).set({ active: false }).where(eq(sources.id, s.id));
  });

  it("impede execuções simultâneas", async () => {
    const slow = new PoliteFetcher({
      minIntervalMs: 0,
      fetchImpl: (async () => {
        await new Promise((r) => setTimeout(r, 300));
        return new Response(callHtml(`15 de maio de ${nextYear}`), { status: 200, headers: { "content-type": "text/html" } });
      }) as typeof fetch,
    });
    const [a, b] = await Promise.all([
      runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher: slow, useAi: false, log: quiet }),
      runMonitor({ trigger: "teste", sourceIds: [sourceId], fetcher: slow, useAi: false, log: quiet }),
    ]);
    expect([a.status, b.status]).toContain("ignorada");
  });
});

describe("congressos", () => {
  it("datas divergentes na página oficial tiram o congresso do calendário até nova revisão", async () => {
    const [c] = await db
      .insert(congresses)
      .values({ slug: "cong-monitorado", name: "Congresso Monitorado", status: "confirmado", submissionDeadline: `${nextYear}-03-15`, startDate: `${nextYear}-09-15`, endDate: `${nextYear}-09-18` })
      .returning();
    const same = `<main>Submissão de trabalhos: até 15 de março de ${nextYear}. O evento será realizado de 15 a 18 de setembro de ${nextYear}.</main>`;
    await processCongressPage(c.id, same, "https://congresso.exemplo", null);
    expect((await db.select().from(congresses).where(eq(congresses.id, c.id)))[0].status).toBe("confirmado");

    const changed = `<main>Submissão de trabalhos: até 30 de março de ${nextYear}. O evento será realizado de 15 a 18 de setembro de ${nextYear}.</main>`;
    const r = await processCongressPage(c.id, changed, "https://congresso.exemplo", null);
    expect(r.changed).toBe(true);
    const [after] = await db.select().from(congresses).where(eq(congresses.id, c.id));
    expect(after.status).toBe("pendente_revisao");
    expect(after.submissionDeadline).toBe(`${nextYear}-03-15`); // dado confirmado não é sobrescrito automaticamente
    expect(after.detected?.submissionDeadline?.date).toBe(`${nextYear}-03-30`);
  });
});

describe("classificação com listas importadas", () => {
  it("vincula por ISSN e calcula o nível com evidência rastreável", async () => {
    const [j] = await db.insert(journals).values({ title: "Journal of Testing", titleNormalized: "journal of testing", issn: "1234-5679", lastEnrichedAt: new Date() }).returning();
    const imp = await startImport({ base: "ABDC", referenceYear: 2022, sourceUrl: "https://abdc.edu.au/abdc-journal-quality-list/", fileName: "abdc.csv" });
    const res = await appendImportRows(imp.id, [
      { issn: "1234-5679", title: "Journal of Testing", value: "A*" },
      { issn: "9999-9999", title: "Outro periódico", value: "B" },
    ]);
    expect(res.matched).toBe(1);
    await finishImport(imp.id);
    const cls = (await getClassifications([j.id])).get(j.id)!;
    expect(cls.level).toBe("MB");
    expect(cls.points).toBe(8);
    expect(cls.decisive?.base).toBe("ABDC");
    expect(cls.decisive?.sourceUrl).toBe("https://abdc.edu.au/abdc-journal-quality-list/");
  });

  it("periódico sem indicadores fica sem classificação verificada", async () => {
    const [j] = await db.insert(journals).values({ title: "Sem Lista", titleNormalized: "sem lista", lastEnrichedAt: new Date() }).returning();
    const { recomputeClassifications } = await import("@/lib/classification/service");
    await recomputeClassifications([j.id]);
    expect((await getClassifications([j.id])).get(j.id)?.level).toBe("NC");
  });
});

describe("sugestões", () => {
  it("convertem-se em formulários pré-preenchidos, sem publicação automática", async () => {
    const [s] = await db
      .insert(suggestions)
      .values({ kind: "evento", title: "Palestra sugerida", description: "Descrição", url: "https://evento.exemplo", submitterName: "Pessoa", submitterEmail: "pessoa@exemplo.org", consent: true })
      .returning();
    const conv = conversionHref(s);
    expect(conv.href).toMatch(/^\/admin\/eventos\/novo\?/);
    const params = new URL(conv.href, "http://x").searchParams;
    expect(params.get("title")).toBe("Palestra sugerida");
    expect(params.get("sugestao")).toBe(String(s.id));
    expect(conversionHref({ ...s, kind: "chamada" }).href).toBe(`/admin/chamadas/nova?sugestao=${s.id}`);
    const [ev] = await db.select({ n: count() }).from(events).where(eq(events.title, "Palestra sugerida"));
    expect(ev.n).toBe(0);
  });
});

describe("LGPD: retenção de dados", () => {
  it("remove e anonimiza dados vencidos", async () => {
    const old = new Date(Date.now() - 400 * 86_400_000);
    const [u] = await db.insert(users).values({ email: "ret@exemplo.org", name: "Ret", passwordHash: "x" }).returning();
    await db.insert(sessions).values({ id: "expirada", userId: u.id, expiresAt: new Date(Date.now() - 1000) });
    await db.insert(loginAttempts).values({ email: "x@y.z", success: false, createdAt: old });
    const [sug] = await db.insert(suggestions).values({ kind: "evento", title: "Antiga", submitterName: "Fulano", submitterEmail: "fulano@exemplo.org", status: "rejeitada", createdAt: old }).returning();
    await db.insert(subscribers).values({ email: "naoconfirmou@exemplo.org", token: "t1", consentAt: old, createdAt: old });

    await applyRetention();

    expect(await db.select().from(sessions).where(eq(sessions.id, "expirada"))).toHaveLength(0);
    expect((await db.select({ n: count() }).from(loginAttempts).where(sql`${loginAttempts.createdAt} < now() - interval '100 days'`))[0].n).toBe(0);
    const [s2] = await db.select().from(suggestions).where(eq(suggestions.id, sug.id));
    expect(s2.submitterEmail).toBe("removido@anonimizado.invalid");
    expect(s2.title).toBe("Antiga");
    expect(await db.select().from(subscribers).where(eq(subscribers.email, "naoconfirmou@exemplo.org"))).toHaveLength(0);
  });
});

describe("dados demonstrativos", () => {
  it("são marcados e removidos por completo", async () => {
    await seedDemo(quiet);
    const [demoEvents] = await db.select({ n: count() }).from(events).where(eq(events.isDemo, true));
    expect(demoEvents.n).toBeGreaterThan(0);
    await clearDemoData();
    for (const t of [events, defenses, calls, congresses, opportunities]) {
      const [r] = await db.select({ n: count() }).from(t).where(eq(t.isDemo, true));
      expect(r.n).toBe(0);
    }
    expect(await db.select().from(users).where(sql`${users.email} like '%@exemplo.test'`)).toHaveLength(0);
    // dados reais permanecem
    expect((await db.select().from(events).where(eq(events.slug, "ev-publicado"))).length).toBe(1);
  });
});

describe("agenda das buscas automáticas", () => {
  it("executa cada horário uma única vez", async () => {
    await db.update(sources).set({ active: false });
    const now = new Date(`${today}T15:30:00Z`); // 12h30 em Brasília
    const first = await tick({ now, log: quiet });
    expect(first.status).toBe("concluida");
    const second = await tick({ now, log: quiet });
    expect(second.status).toBe("ignorada");
    expect(second.skipped).toMatch(/já executado/);
  });

  it("respeita a desativação no painel", async () => {
    const { saveSchedule } = await import("@/lib/monitor/schedule");
    await saveSchedule({ enabled: false, hours: [6, 12, 18], timezone: "America/Sao_Paulo" });
    const r = await tick({ log: quiet });
    expect(r.status).toBe("ignorada");
    expect(r.skipped).toMatch(/desativado/);
    await saveSchedule({ enabled: true, hours: [6, 12, 18], timezone: "America/Sao_Paulo" });
  });
});

describe("backup", () => {
  it("exporta e restaura todo o conteúdo em outro banco", async () => {
    const data = await exportAll({ includeSecrets: true });
    const before = Object.fromEntries(Object.entries(data.tables).map(([k, v]) => [k, v.length]));
    const other = createDatabase("pglite:memory");
    setDatabaseForTests(other);
    try {
      await runMigrations();
      await restoreAll(JSON.parse(JSON.stringify(data)), { log: quiet });
      const again = await exportAll({ includeSecrets: true });
      const after = Object.fromEntries(Object.entries(again.tables).map(([k, v]) => [k, v.length]));
      expect(after).toEqual(before);
      // sequências ajustadas: novos registros não colidem com os restaurados
      const [ev] = await db.insert(events).values({ slug: "pos-restauracao", title: "Novo", categorySlug: "cursos", startsAt: new Date() }).returning();
      expect(ev.id).toBeGreaterThan(Math.max(...(data.tables.events as { id: number }[]).map((e) => e.id)));
    } finally {
      await other.close();
      setDatabaseForTests(main);
    }
  });
});
