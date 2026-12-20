/**
 * Executor do monitoramento. Roda no servidor (script, GitHub Actions ou rota protegida),
 * independentemente de haver usuários no site.
 */
import { and, asc, desc, eq, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, concursos, congresses, journals, monitorErrors, monitorRuns, opportunities, researchLines, settings, sources } from "@/db/schema";
import { addDaysIso, todayIso } from "@/lib/dates";
import { recomputeClassifications, linkIndicatorsToJournal } from "@/lib/classification/service";
import { notifyTeam } from "@/lib/newsletter/email";
import { applyRetention } from "@/lib/retention";
import { sha256 } from "@/lib/text";
import { processCandidate, type PipelineContext } from "./calls-pipeline";
import { processCongressPage } from "./congress";
import { enrichJournal } from "./enrich";
import { CFP_RE, parseHtml } from "./extract";
import { candidateLinks, looksLikeFeed, ojsAnnouncementsUrl, ojsFeedUrls, parseFeed, parseOjsAnnouncementList, type FeedItem } from "./feeds";
import { FetchError, PoliteFetcher } from "./http";
import { GENERIC_LINK_RE, OPPORTUNITY_RE, processOpportunityPage } from "./opportunities";
import { currentSlot, getSchedule } from "./schedule";
import { processConcursoSource } from "@/lib/concursos/sources";
import { maintainConcursos } from "@/lib/concursos/maintenance";
import { watchConcursos } from "@/lib/concursos/watch";
import { sendConcursoAlerts } from "@/lib/concursos/alerts";

export type RunOptions = {
  trigger: "agendado" | "manual" | "api" | "teste";
  slot?: string | null;
  userId?: number | null;
  sourceIds?: number[];
  /** Fontes ainda não verificadas desde este instante (execução incremental). */
  dueBefore?: Date | null;
  timeBudgetMs?: number | null;
  /** Reverifica os concursos publicados. Padrão: sim nas execuções completas, não quando há fontes escolhidas. */
  watchConcursos?: boolean;
  fetcher?: PoliteFetcher;
  useAi?: boolean;
  maxItemsPerSource?: number;
  log?: (msg: string) => void;
};

export type RunSummary = {
  runId: number | null;
  status: string;
  sourcesChecked: number;
  itemsFound: number;
  itemsNew: number;
  itemsUpdated: number;
  errors: number;
  skipped?: string;
  remainingSources?: number;
};

const LOCK_KEY = "monitor_lock";
const LOCK_MINUTES = 45;

/** Trava baseada em linha do banco (funciona com pools de conexão e em ambientes serverless). */
async function acquireLock(owner: string): Promise<boolean> {
  const expiresAt = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
  const value = { owner, expiresAt };
  const rows = await db
    .insert(settings)
    .values({ key: LOCK_KEY, value })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date() },
      setWhere: sql`(${settings.value}->>'expiresAt')::timestamptz < now()`,
    })
    .returning({ key: settings.key, value: settings.value });
  return rows.length > 0 && (rows[0].value as { owner: string }).owner === owner;
}

async function releaseLock(owner: string) {
  await db.delete(settings).where(and(eq(settings.key, LOCK_KEY), sql`${settings.value}->>'owner' = ${owner}`));
}

export async function isMonitorRunning() {
  const [row] = await db.select().from(settings).where(eq(settings.key, LOCK_KEY));
  if (!row) return false;
  return new Date((row.value as { expiresAt: string }).expiresAt).getTime() > Date.now();
}

async function logError(runId: number | null, sourceId: number | null, url: string | null, err: unknown) {
  const e = err as FetchError;
  const type = e instanceof FetchError ? e.kind : "outro";
  await db.insert(monitorErrors).values({
    runId,
    sourceId,
    url,
    errorType: type,
    httpStatus: e instanceof FetchError ? e.status ?? null : null,
    message: String((err as Error)?.message ?? err).slice(0, 1000),
  });
}

type SourceRow = typeof sources.$inferSelect;
export type SearchItem = FeedItem & { snippet?: string };

function stripTags(s: string | undefined | null) {
  return (s ?? "").replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").trim();
}

/**
 * Fonte do tipo "search": consulta a API oficial do Brave Search (chave própria, plano gratuito),
 * em vez de raspar buscadores — o que violaria os termos de uso deles.
 * O campo `url` da fonte guarda a consulta. Sem BRAVE_SEARCH_API_KEY, a fonte falha com aviso claro.
 */
export function searchConfigured() {
  return !!process.env.BRAVE_SEARCH_API_KEY;
}

async function searchItems(source: SourceRow, fetcher: PoliteFetcher, max: number): Promise<SearchItem[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) throw new FetchError("Fonte de busca requer a variável BRAVE_SEARCH_API_KEY, que não está configurada", "http");
  const q = encodeURIComponent(source.url);
  const data = await fetcher.getJson<{ web?: { results?: { title?: string; url: string; description?: string }[] } }>(
    `https://api.search.brave.com/res/v1/web/search?q=${q}&count=${Math.min(20, Math.max(5, max))}&freshness=py`,
    { "X-Subscription-Token": key },
  );
  return (data.web?.results ?? []).map((r) => ({ title: stripTags(r.title), link: r.url, published: null, contentHtml: null, snippet: stripTags(r.description) }));
}

/** Busca manual (painel): mesma API oficial usada pelas fontes do tipo "search". Não grava nada. */
export async function searchWeb(query: string, max = 10): Promise<SearchItem[]> {
  return searchItems({ url: query } as SourceRow, new PoliteFetcher({ minIntervalMs: 0 }), max);
}

/** Fonte técnica (inativa) à qual se vinculam as chamadas verificadas manualmente pelo painel. */
export async function manualSource(): Promise<SourceRow> {
  const URL_KEY = "manual:painel";
  const [found] = await db.select().from(sources).where(eq(sources.url, URL_KEY));
  if (found) return found;
  const [created] = await db
    .insert(sources)
    .values({ name: "Verificação manual pelo painel", kind: "html", mode: "single", url: URL_KEY, target: "calls", active: false, official: false, notes: "Registro técnico: agrupa endereços verificados manualmente pela equipe. Não é consultado pelo monitoramento automático." })
    .returning();
  return created;
}

async function itemsFromSource(source: SourceRow, fetcher: PoliteFetcher, max: number): Promise<{ items: FeedItem[]; listingHash: string | null; notModified: boolean; status: number }> {
  if (source.kind === "ojs") {
    for (const feedUrl of ojsFeedUrls(source.url)) {
      try {
        const res = await fetcher.get(feedUrl, { accept: "application/atom+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5" });
        if (looksLikeFeed(res.body, res.contentType)) {
          return { items: parseFeed(res.body, feedUrl).slice(0, max * 2), listingHash: sha256(res.body), notModified: false, status: res.status };
        }
      } catch {
        /* feed indisponível ou não permitido pelo robots.txt: tenta a página de avisos (que também passa pelo robots.txt) */
      }
    }
    const listUrl = ojsAnnouncementsUrl(source.url);
    const res = await fetcher.get(listUrl);
    return { items: parseOjsAnnouncementList(res.body, res.finalUrl).slice(0, max * 2), listingHash: sha256(res.body), notModified: false, status: res.status };
  }
  if (source.kind === "rss") {
    const res = await fetcher.get(source.url, { accept: "application/atom+xml,application/rss+xml,application/xml;q=0.9,*/*;q=0.5", etag: source.etag, lastModified: source.lastModified });
    if (res.notModified) return { items: [], listingHash: source.contentHash, notModified: true, status: 304 };
    return { items: parseFeed(res.body, source.url).slice(0, max * 2), listingHash: sha256(res.body), notModified: false, status: res.status };
  }
  // html / opportunity: página de listagem
  const res = await fetcher.get(source.url);
  if (source.mode === "single") {
    return { items: [{ title: "", link: res.finalUrl, published: null, contentHtml: res.body }], listingHash: sha256(res.body), notModified: false, status: res.status };
  }
  const page = parseHtml(res.body, res.finalUrl);
  const pattern = source.target === "opportunities" ? OPPORTUNITY_RE : CFP_RE;
  const extra = source.keywords?.length ? new RegExp(source.keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i") : null;
  const links = candidateLinks(page.links, res.finalUrl, extra ? new RegExp(`${pattern.source}|${extra.source}`, "i") : pattern, max);
  return { items: links.map((l) => ({ title: l.text, link: l.href, published: null, contentHtml: null })), listingHash: sha256(res.body), notModified: false, status: res.status };
}

async function processSource(source: SourceRow, ctx: PipelineContext & { runId: number | null; maxItems: number }) {
  const result = { found: 0, created: 0, updated: 0, errors: 0 };
  if (source.target === "concursos") {
    // Concursos: busca mais restrita por fonte (cada item pode exigir o download do edital em PDF)
    const r = await processConcursoSource(source, { fetcher: ctx.fetcher, runId: ctx.runId, log: ctx.log, maxItems: Math.min(ctx.maxItems, 12), minRelevance: 20 });
    for (const e of r.errorList) await logError(ctx.runId, source.id, e.url, e.err);
    return { found: r.found, created: r.created, updated: r.updated, errors: r.errors };
  }
  if (source.kind === "congress") {
    if (!source.congressId) throw new Error("Fonte de congresso sem congresso vinculado");
    const res = await ctx.fetcher.get(source.url);
    const r = await processCongressPage(source.congressId, res.body, res.finalUrl, ctx.runId);
    result.found = 1;
    if (r.changed) result.updated = 1;
    return result;
  }

  if (source.kind === "search") {
    const results = (await searchItems(source, ctx.fetcher, ctx.maxItems)).filter((r) => CFP_RE.test(`${r.title} ${r.snippet ?? ""}`));
    result.found = results.length;
    for (const r of results.slice(0, ctx.maxItems)) {
      try {
        let candidate: Parameters<typeof processCandidate>[0];
        try {
          const page = await ctx.fetcher.get(r.link);
          candidate = { url: page.finalUrl, titleHint: r.title, html: page.body, source, httpStatus: page.status };
        } catch (e) {
          if (!(e instanceof FetchError) || !(e.kind === "robots" || e.status === 401 || e.status === 403)) throw e;
          // A página não permite acesso automatizado: registra apenas o resumo do buscador, para revisão humana.
          candidate = {
            url: r.link,
            titleHint: r.title,
            text: `${r.title}\n\n${r.snippet ?? ""}`,
            source,
            httpStatus: e.status,
            note: "A página oficial bloqueia acesso automatizado; dados obtidos apenas do resumo do buscador — confira no site",
          };
        }
        const res = await processCandidate(candidate, ctx);
        if (res.created) result.created++;
        if (res.updated) result.updated++;
      } catch (err) {
        result.errors++;
        await logError(ctx.runId, source.id, r.link, err);
      }
    }
    return result;
  }

  const { items, notModified } = await itemsFromSource(source, ctx.fetcher, ctx.maxItems);
  if (notModified) return result;
  const extraRe = source.keywords?.length ? new RegExp(source.keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i") : null;
  const relevant = items.filter((it) => {
    if (source.target === "opportunities" && GENERIC_LINK_RE.test(it.title.trim())) return false;
    if (source.mode === "single" || source.kind === "html" || source.kind === "opportunity") return true; // já filtrados por link
    const text = `${it.title} ${(it.contentHtml ?? "").slice(0, 3000)}`;
    return CFP_RE.test(text) || (extraRe?.test(text) ?? false);
  });
  result.found = relevant.length;

  for (const item of relevant.slice(0, ctx.maxItems)) {
    try {
      // Sempre lê a página oficial do item (evidência), exceto no modo "single", em que ela já foi lida.
      let html: string;
      let finalUrl = item.link;
      let status = 200;
      if (source.mode === "single" && item.contentHtml) {
        html = item.contentHtml;
      } else {
        const page = await ctx.fetcher.get(item.link);
        html = page.body;
        finalUrl = page.finalUrl;
        status = page.status;
      }
      if (source.target === "opportunities") {
        const r = await processOpportunityPage(source, finalUrl, html!, item.title || null, ctx.runId);
        if (r.created) result.created++;
        if (r.updated) result.updated++;
      } else {
        const r = await processCandidate({ url: finalUrl, titleHint: item.title || null, html: html!, source, httpStatus: status }, ctx);
        if (r.created) result.created++;
        if (r.updated) result.updated++;
      }
    } catch (err) {
      result.errors++;
      await logError(ctx.runId, source.id, item.link, err);
    }
  }
  return result;
}

/** Tarefas de manutenção executadas a cada rodada. */
export async function maintenance(runId: number | null) {
  const today = todayIso();
  // Chamadas com prazo vencido: encerradas; encerradas há mais de 30 dias: arquivadas.
  await db
    .update(calls)
    .set({ status: "encerrada", updatedAt: new Date() })
    .where(and(inArray(calls.status, ["confirmada", "pendente_revisao"]), lt(calls.deadline, today)));
  await db
    .update(calls)
    .set({ status: "arquivada", updatedAt: new Date() })
    .where(and(eq(calls.status, "encerrada"), lt(calls.deadline, addDaysIso(today, -30))));
  await db
    .update(opportunities)
    .set({ status: "encerrado", updatedAt: new Date() })
    .where(and(inArray(opportunities.status, ["publicado", "pendente_revisao"]), lt(opportunities.deadline, today)));
  await db
    .update(congresses)
    .set({ status: "encerrado", updatedAt: new Date() })
    .where(and(ne(congresses.status, "encerrado"), lt(sql`coalesce(${congresses.endDate}, ${congresses.startDate})`, today)));
  try {
    await maintainConcursos(runId);
  } catch (err) {
    await logError(runId, null, null, err);
  }
  try {
    await applyRetention();
  } catch (err) {
    await logError(runId, null, null, err);
  }
}

/**
 * Aviso à equipe (NOTIFY_EMAIL) após execuções agendadas: itens novos aguardando revisão e
 * fontes que falharam 3 vezes seguidas. Silencioso sem e-mail configurado.
 */
async function notifyAfterRun(runId: number, summary: RunSummary, trigger: RunOptions["trigger"]) {
  if (trigger !== "agendado") return;
  try {
    const failing = await db
      .select({ name: sources.name, err: sources.lastError })
      .from(sources)
      .where(and(eq(sources.active, true), eq(sources.consecutiveFailures, 3)));
    const [pending] = await db.select({ n: sql<number>`count(*)::int` }).from(calls).where(eq(calls.status, "pendente_revisao"));
    const [pendingConc] = await db.select({ n: sql<number>`count(*)::int` }).from(concursos).where(eq(concursos.status, "pendente_revisao"));
    if (!summary.itemsNew && !failing.length) return;
    const site = (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
    const lines = [
      `Execução #${runId} do monitoramento: ${summary.sourcesChecked} fontes verificadas, ${summary.itemsNew} itens novos, ${summary.itemsUpdated} atualizados.`,
      `Chamadas aguardando revisão: ${pending?.n ?? 0} — ${site}/admin/chamadas`,
      `Concursos aguardando revisão: ${pendingConc?.n ?? 0} — ${site}/admin/concursos`,
      ...(failing.length ? ["", "Fontes com 3 falhas seguidas (verifique se o endereço mudou):", ...failing.map((f) => `- ${f.name}: ${f.err ?? "erro"}`), `${site}/admin/monitoramento`] : []),
    ];
    await notifyTeam(summary.itemsNew ? `${summary.itemsNew} novo(s) item(ns) encontrados pelo monitoramento` : "Fontes com falhas no monitoramento", lines.join("\n"));
  } catch (err) {
    console.error("[notifyAfterRun]", err);
  }
}

export async function runMonitor(opts: RunOptions): Promise<RunSummary> {
  const log = opts.log ?? ((m: string) => console.log(`[monitor] ${m}`));
  const owner = `${opts.trigger}-${process.pid}-${Date.now()}`;
  if (!(await acquireLock(owner))) {
    log("Outra execução está em andamento; esta foi ignorada.");
    return { runId: null, status: "ignorada", sourcesChecked: 0, itemsFound: 0, itemsNew: 0, itemsUpdated: 0, errors: 0, skipped: "Outra execução em andamento" };
  }
  const started = Date.now();
  const [run] = await db.insert(monitorRuns).values({ trigger: opts.trigger, slot: opts.slot ?? null, triggeredBy: opts.userId ?? null }).returning();
  let notes: string | null = null;
  const summary: RunSummary = { runId: run.id, status: "executando", sourcesChecked: 0, itemsFound: 0, itemsNew: 0, itemsUpdated: 0, errors: 0 };
  try {
    const fetcher = opts.fetcher ?? new PoliteFetcher();
    const lines = (await db.select().from(researchLines).where(eq(researchLines.active, true))).map((l) => ({ slug: l.slug, keywords: l.keywords }));
    const ctx = { runId: run.id, lines, fetcher, log, useAi: opts.useAi, maxItems: opts.maxItemsPerSource ?? 12 };

    const where = [eq(sources.active, true)];
    if (opts.sourceIds?.length) where.push(inArray(sources.id, opts.sourceIds));
    if (opts.dueBefore) where.push(or(isNull(sources.lastCheckedAt), lt(sources.lastCheckedAt, opts.dueBefore))!);
    const list = await db.select().from(sources).where(and(...where)).orderBy(sql`${sources.lastCheckedAt} asc nulls first`, asc(sources.id));

    // Reverificação dos concursos publicados. Vem antes das fontes, com parte do tempo reservada, para não ser
    // prejudicada quando a execução é interrompida pelo limite de duração do servidor.
    let watchNote: string | null = null;
    if (opts.watchConcursos ?? !opts.sourceIds?.length) {
      const w = await watchConcursos({
        fetcher,
        runId: run.id,
        log,
        budgetMs: opts.timeBudgetMs ? Math.min(80_000, opts.timeBudgetMs * 0.35) : null,
        maxAgeHours: opts.trigger === "manual" ? 0 : 4,
        onError: (url, err) => logError(run.id, null, url, err),
      });
      summary.itemsUpdated += w.changed;
      summary.errors += w.errors;
      if (w.checked) watchNote = `${w.checked} concurso(s) reverificado(s), ${w.changed} com mudança, ${w.errors} sem leitura${w.remaining ? `, ${w.remaining} para a próxima execução` : ""}`;
      if (watchNote) log(`Reverificação: ${watchNote}`);
    }
    notes = watchNote;

    let processed = 0;
    for (const source of list) {
      if (opts.timeBudgetMs && Date.now() - started > opts.timeBudgetMs) break;
      processed++;
      log(`Fonte: ${source.name} (${source.kind}) — ${source.url}`);
      try {
        const r = await processSource(source, ctx);
        summary.itemsFound += r.found;
        summary.itemsNew += r.created;
        summary.itemsUpdated += r.updated;
        summary.errors += r.errors;
        await db
          .update(sources)
          .set({ lastCheckedAt: new Date(), lastSuccessAt: new Date(), lastStatus: 200, lastError: null, consecutiveFailures: 0, itemsFound: r.found, updatedAt: new Date() })
          .where(eq(sources.id, source.id));
      } catch (err) {
        summary.errors++;
        await logError(run.id, source.id, source.url, err);
        log(`  Falha: ${(err as Error).message}`);
        await db
          .update(sources)
          .set({
            lastCheckedAt: new Date(),
            lastStatus: err instanceof FetchError ? err.status ?? null : null,
            lastError: String((err as Error).message).slice(0, 500),
            consecutiveFailures: sql`${sources.consecutiveFailures} + 1`,
            updatedAt: new Date(),
          })
          .where(eq(sources.id, source.id));
      }
      summary.sourcesChecked++;
    }
    summary.remainingSources = list.length - processed;

    await maintenance(run.id);

    // Enriquecimento de metadados (até 8 periódicos por execução, revisados a cada 30 dias).
    // Monitorados primeiro; os do catálogo importado entram aos poucos, dos mais recentes para os mais antigos.
    if (!opts.timeBudgetMs || Date.now() - started < opts.timeBudgetMs) {
      const stale = await db
        .select({ id: journals.id })
        .from(journals)
        .where(and(or(isNull(journals.lastEnrichedAt), lte(journals.lastEnrichedAt, new Date(Date.now() - 30 * 86_400_000)))!, or(sql`${journals.issn} is not null`, sql`${journals.eissn} is not null`)!))
        .orderBy(desc(journals.monitored), sql`${journals.lastEnrichedAt} asc nulls first`, desc(journals.id))
        .limit(8);
      for (const j of stale) {
        try {
          const rep = await enrichJournal(j.id, new PoliteFetcher({ minIntervalMs: 1000 }));
          await linkIndicatorsToJournal(j.id);
          for (const w of rep.warnings) log(`  Enriquecimento: ${w}`);
        } catch (err) {
          await logError(run.id, null, null, err);
        }
      }
      if (stale.length) await recomputeClassifications(stale.map((s) => s.id));
    }

    summary.status = summary.remainingSources && summary.remainingSources > 0 ? "parcial" : summary.errors ? "concluida_com_erros" : "concluida";
    await notifyAfterRun(run.id, summary, opts.trigger);
    if (opts.trigger === "agendado") {
      try {
        const a = await sendConcursoAlerts();
        if (a.sent || a.skipped) log(`Alertas de concursos: ${a.sent} enviado(s)${a.skipped ? ` — ${a.skipped}` : ""}`);
      } catch (err) {
        await logError(run.id, null, null, err);
      }
    }
  } catch (err) {
    summary.status = "falhou";
    summary.errors++;
    await logError(run.id, null, null, err);
    log(`Execução falhou: ${(err as Error).message}`);
  } finally {
    await db
      .update(monitorRuns)
      .set({
        finishedAt: new Date(),
        status: summary.status,
        sourcesChecked: summary.sourcesChecked,
        itemsFound: summary.itemsFound,
        itemsNew: summary.itemsNew,
        itemsUpdated: summary.itemsUpdated,
        errorsCount: summary.errors,
        notes: [notes, summary.remainingSources ? `${summary.remainingSources} fonte(s) ficaram para a próxima execução` : null].filter(Boolean).join("; ") || null,
      })
      .where(eq(monitorRuns.id, run.id));
    await releaseLock(owner);
  }
  log(`Concluído: ${summary.sourcesChecked} fontes, ${summary.itemsFound} itens, ${summary.itemsNew} novos, ${summary.itemsUpdated} atualizados, ${summary.errors} erros.`);
  return summary;
}

/**
 * Chamado de hora em hora pelo agendador externo. Executa somente se houver horário programado
 * pendente (fontes ainda não verificadas desde o início do horário).
 */
export async function tick(opts: { timeBudgetMs?: number | null; now?: Date; log?: (m: string) => void; trigger?: RunOptions["trigger"] } = {}): Promise<RunSummary> {
  const now = opts.now ?? new Date();
  const sched = await getSchedule();
  const empty = { runId: null, sourcesChecked: 0, itemsFound: 0, itemsNew: 0, itemsUpdated: 0, errors: 0 };
  if (!sched.enabled) return { ...empty, status: "ignorada", skipped: "Monitoramento automático desativado no painel" };
  const slot = currentSlot(now, sched);
  if (!slot) return { ...empty, status: "ignorada", skipped: "Nenhum horário configurado" };
  const [pending] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sources)
    .where(and(eq(sources.active, true), or(isNull(sources.lastCheckedAt), lt(sources.lastCheckedAt, slot.startsAt))!));
  const [lastForSlot] = await db.select().from(monitorRuns).where(eq(monitorRuns.slot, slot.slot)).orderBy(desc(monitorRuns.id)).limit(1);
  if (!pending?.n && lastForSlot) return { ...empty, status: "ignorada", skipped: `Horário ${slot.slot} já executado` };
  if (!pending?.n && !lastForSlot) {
    // Nenhuma fonte pendente (ex.: execução manual recente), mas registra a manutenção do horário.
    await maintenance(null);
    const [run] = await db.insert(monitorRuns).values({ trigger: opts.trigger ?? "agendado", slot: slot.slot, status: "concluida", finishedAt: new Date(), notes: "Todas as fontes já haviam sido verificadas neste horário" }).returning();
    return { ...empty, runId: run.id, status: "concluida" };
  }
  return runMonitor({ trigger: opts.trigger ?? "agendado", slot: slot.slot, dueBefore: slot.startsAt, timeBudgetMs: opts.timeBudgetMs ?? null, log: opts.log });
}
