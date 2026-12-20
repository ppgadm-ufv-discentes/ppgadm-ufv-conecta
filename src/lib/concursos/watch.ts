/**
 * Reverificação dos concursos já publicados: relê a página oficial de cada edital em andamento e procura
 * retificações, documentos novos, prorrogações, suspensões e cancelamentos.
 *
 * - Retificações encontradas na página do próprio edital são registradas, com histórico.
 * - A data final só muda sozinha quando o texto oficial fala em prorrogação e traz data posterior.
 * - Qualquer outra divergência (data diferente, sinal de suspensão) vai para conferência no painel.
 * - Páginas bloqueadas ou sem texto legível não são contornadas: a falha fica registrada.
 */
import { and, eq, gte, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { concursos, history, type ConcursoLink } from "@/db/schema";
import { addDaysIso, formatDateIso, todayIso } from "@/lib/dates";
import { parseHtml } from "@/lib/monitor/extract";
import type { PoliteFetcher } from "@/lib/monitor/http";
import { fold, normalizeUrl, truncate } from "@/lib/text";
import { isRectificationLink } from "./classify";
import { extractConcurso, type ExtractedConcurso } from "./extract";
import { editalNumberKey } from "./identity";
import { looksLikePdf, pdfToPages } from "./pdf";

type Row = typeof concursos.$inferSelect;

export type WatchResult = { checked: number; changed: number; errors: number; remaining: number };
export type WatchOptions = {
  fetcher: PoliteFetcher;
  runId: number | null;
  /** Tempo máximo desta etapa. */
  budgetMs?: number | null;
  /** Reverifica só o que foi lido há mais de tantas horas (0 = todos). */
  maxAgeHours?: number;
  onError?: (url: string, err: unknown) => Promise<void>;
  log?: (m: string) => void;
};

const DOC_RE = /edital|retifica|errata|aditivo|aviso|comunicado|cronograma|prorroga|suspens|cancela|anexo|homologa|convoca|resultado|gabarito/i;
const STOP_RE = /\b(suspens[aã]o|suspenso|cancelamento|cancelado|revoga[cç][aã]o|revogado|anula[cç][aã]o|anulado)\b/i;

/** O rótulo cita outro número de edital? (páginas que reúnem vários concursos) */
function citesOtherEdital(label: string, c: Row) {
  const own = editalNumberKey(c.editalNumber);
  const m = /edital\s*(?:n[º°o.]*\s*)?(\d{1,4})\s*[/-]\s*(\d{4})/i.exec(label);
  return !!(own && m && (String(Number(m[1])) !== own || (c.editalYear && Number(m[2]) !== c.editalYear)));
}

/** Página inicial ou listagem geral: não dá para atribuir documentos a um edital específico. */
function isSharedPage(url: string) {
  return new URL(url).pathname.replace(/\/$/, "") === "";
}

/** Nova data final informada com prorrogação, posterior à gravada. */
function extension(x: ExtractedConcurso, c: Row) {
  return x.prorrogacao && x.registrationEnd && c.registrationEnd && x.registrationEnd > c.registrationEnd ? x.registrationEnd : null;
}

export async function watchOne(c: Row, opts: Pick<WatchOptions, "fetcher" | "runId" | "log">): Promise<{ changed: boolean }> {
  const now = new Date();
  const url = c.officialUrl!;
  const res = await opts.fetcher.get(url);
  const page = parseHtml(res.body, res.finalUrl);
  const text = page.mainText || page.text;
  if (text.trim().length < 80 && page.links.length < 5) throw new Error("A página oficial não traz texto legível sem navegador; confira manualmente");

  const locked = new Set(c.lockedFields ?? []);
  const shared = isSharedPage(url);
  const patch: Partial<typeof concursos.$inferInsert> = {};
  const pending = { ...(c.pendingChanges ?? {}) };
  const reasons = new Set(c.reviewReasons ?? []);
  const log: (typeof history.$inferInsert)[] = [];
  const add = (changeType: string, newValue: unknown, note: string, oldValue: unknown = null) => log.push({ entity: "concurso", entityId: c.id, changeType, oldValue: oldValue as never, newValue: newValue as never, runId: opts.runId, note });
  const propose = (field: string, current: unknown, next: unknown, snippet: string | null) => {
    if (JSON.stringify(pending[field]?.new ?? null) === JSON.stringify(next)) return;
    pending[field] = { old: current, new: next, snippet, at: now.toISOString() };
    reasons.add("Alterações detectadas pelo monitoramento aguardam conferência");
    add("alteracao_detectada", { [field]: next, trecho: snippet }, "Aguardando conferência no painel", current);
  };

  // Documentos da página, comparados com os da leitura anterior
  const seen = new Set<string>();
  const docs = page.links
    .filter((l) => /^https?:/i.test(l.href) && (/\.pdf($|\?)/i.test(l.href) || DOC_RE.test(l.text)) && !citesOtherEdital(l.text, c))
    .map((l) => ({ label: truncate(l.text.replace(/\s+/g, " ").trim() || "Documento", 160), url: l.href, key: normalizeUrl(l.href) }))
    .filter((d) => (seen.has(d.key) ? false : (seen.add(d.key), true)))
    .slice(0, 300);
  const before = c.evidence?.watch?.docs ? new Set(c.evidence.watch.docs) : null;
  const known = new Set([...(c.rectifications ?? []).map((r) => normalizeUrl(r.url)), ...(c.editalUrl ? [normalizeUrl(c.editalUrl)] : [])]);
  const knownLabels = new Set((c.rectifications ?? []).map((r) => fold(r.label)));
  const freshDocs = before ? docs.filter((d) => !before.has(d.key) && !known.has(d.key)) : [];
  const rect = docs.filter((d) => isRectificationLink(d.label) && !known.has(d.key) && !knownLabels.has(fold(d.label)) && (!before || !before.has(d.key)));

  if (rect.length && !shared && !locked.has("rectifications")) {
    const day = todayIso(now);
    // Na primeira leitura não se sabe quando a retificação saiu: registra sem data
    const list: ConcursoLink[] = rect.slice(0, 20).map((d) => ({ label: d.label, url: d.url, date: before ? day : null }));
    patch.rectifications = [...(c.rectifications ?? []), ...list];
    add("retificacao", list, `${list.map((l) => l.label).join("; ")}`.slice(0, 400));
  }
  const others = freshDocs.filter((d) => shared || !rect.includes(d));
  if (others.length) {
    if (shared) {
      reasons.add("Há documento novo na página oficial, que reúne vários editais: confira se diz respeito a este");
      add("alteracao_detectada", others.map(({ label, url: u }) => ({ label, url: u })), "Documento novo em página com vários editais");
    } else add("documento_novo", others.map(({ label, url: u }) => ({ label, url: u })), others.slice(0, 5).map((d) => d.label).join("; "));
  }

  // Datas e situação: texto da página e das retificações recém-publicadas
  const readings: { x: ExtractedConcurso; from: string }[] = [];
  if (!shared) readings.push({ x: extractConcurso({ pages: [text], pdf: false }, page.title ?? ""), from: "página oficial" });
  if (before && !shared)
    for (const d of rect.slice(0, 2)) {
      try {
        const bin = await opts.fetcher.getBinary(d.url);
        if (!looksLikePdf(bin.bytes, bin.contentType)) continue;
        const pdf = await pdfToPages(bin.bytes);
        if (!pdf.scanned) readings.push({ x: extractConcurso(pdf, d.label), from: d.label });
      } catch (err) {
        opts.log?.(`  Retificação não lida (${d.url}): ${(err as Error).message}`);
      }
    }
  for (const { x, from } of readings) {
    const current = (patch.registrationEnd as string | undefined) ?? c.registrationEnd;
    const end = extension(x, { ...c, registrationEnd: current });
    const snippet = (x.evidence.prorrogacao ?? x.evidence.inscricoes)?.snippet ?? null;
    if (end && !locked.has("registrationEnd")) {
      patch.registrationEnd = end;
      // O horário gravado valia para a data anterior
      patch.registrationEndTime = null;
      patch.extended = true;
      if (c.stage === "encerrado" && end >= todayIso(now)) patch.stage = "edital_publicado";
      delete pending.registrationEnd;
      add("prazo_alterado", { registrationEnd: end, trecho: snippet, origem: from }, `Prorrogação de inscrições detectada: até ${formatDateIso(end)}`, current);
    } else if (x.registrationEnd && current && x.registrationEnd !== current && x.evidence.inscricoes?.snippet) propose("registrationEnd", current, x.registrationEnd, snippet);
    if (x.stageSignal && ["suspenso", "cancelado"].includes(x.stageSignal) && c.stage !== x.stageSignal) propose("stage", c.stage, x.stageSignal, `Indicação de ${x.stageSignal} (${from})`);
  }
  const stop = freshDocs.find((d) => STOP_RE.test(d.label));
  if (stop && !shared) propose("stage", c.stage, /cancel|revog|anul/i.test(stop.label) ? "cancelado" : "suspenso", `Documento novo na página oficial: ${stop.label}`);

  const changed = log.length > 0;
  await db
    .update(concursos)
    .set({
      ...patch,
      pendingChanges: pending,
      reviewReasons: [...reasons],
      lastVerifiedAt: now,
      ...(changed ? { lastChangedAt: now } : {}),
      evidence: { ...c.evidence, watch: { at: now.toISOString(), ok: true, docs: docs.map((d) => d.key) } },
    })
    .where(eq(concursos.id, c.id));
  if (log.length) await db.insert(history).values(log);
  return { changed };
}

/** Editais publicados ainda em andamento (inscrições, ou prova ainda por vir), do mais antigo na fila ao mais recente. */
export async function watchConcursos(opts: WatchOptions): Promise<WatchResult> {
  const started = Date.now();
  const today = todayIso();
  const limit = started - (opts.maxAgeHours ?? 4) * 3_600_000;
  const rows = await db
    .select()
    .from(concursos)
    .where(and(eq(concursos.status, "publicado"), eq(concursos.isDemo, false), or(isNull(concursos.registrationEnd), gte(concursos.registrationEnd, addDaysIso(today, -5)), gte(concursos.examDate, today))));
  const at = (c: Row) => (c.evidence?.watch?.at ? Date.parse(c.evidence.watch.at) : 0);
  const due = rows.filter((c) => c.officialUrl && c.stage !== "cancelado" && at(c) <= limit).sort((a, b) => at(a) - at(b));
  const out: WatchResult = { checked: 0, changed: 0, errors: 0, remaining: 0 };
  for (const [i, c] of due.entries()) {
    if (opts.budgetMs && Date.now() - started > opts.budgetMs) {
      out.remaining = due.length - i;
      break;
    }
    out.checked++;
    try {
      const r = await watchOne(c, opts);
      if (r.changed) out.changed++;
    } catch (err) {
      out.errors++;
      const error = String((err as Error).message ?? err).slice(0, 300);
      opts.log?.(`  Reverificação #${c.id}: ${error}`);
      await db
        .update(concursos)
        .set({ evidence: { ...c.evidence, watch: { at: new Date().toISOString(), ok: false, error, docs: c.evidence?.watch?.docs } } })
        .where(eq(concursos.id, c.id));
      await opts.onError?.(c.officialUrl!, err);
    }
  }
  return out;
}
