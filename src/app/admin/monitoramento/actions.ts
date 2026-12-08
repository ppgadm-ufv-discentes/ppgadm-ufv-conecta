"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { researchLines } from "@/db/schema";
import { eq } from "drizzle-orm";
import { audit, requirePermission } from "@/lib/auth/session";
import { processCandidate } from "@/lib/monitor/calls-pipeline";
import { extractCall } from "@/lib/monitor/extract";
import { FetchError, PoliteFetcher } from "@/lib/monitor/http";
import { isMonitorRunning, manualSource, runMonitor, searchConfigured, searchWeb } from "@/lib/monitor/runner";
import { saveSchedule } from "@/lib/monitor/schedule";
import { TIMEZONE } from "@/lib/dates";
import { isHttpUrl } from "@/lib/text";

/** Dispara uma execução completa em segundo plano (após a resposta). */
export async function runNowAction() {
  const user = await requirePermission("monitor.run");
  if (await isMonitorRunning()) redirect("/admin/monitoramento?erro=em-andamento");
  const budget = Number(process.env.CRON_TIME_BUDGET_MS ?? 240_000) || 240_000;
  after(async () => {
    try {
      await runMonitor({ trigger: "manual", userId: user.id, timeBudgetMs: budget });
    } catch (err) {
      console.error("[runNow]", err);
    }
  });
  await audit(user.id, "executar_monitoramento", "monitoramento", null);
  redirect("/admin/monitoramento?ok=executando");
}

export async function saveScheduleAction(form: FormData) {
  const user = await requirePermission("monitor.manage");
  const hours = form
    .getAll("hours")
    .map((h) => Number(h))
    .filter((h) => Number.isInteger(h) && h >= 0 && h <= 23);
  const enabled = form.get("enabled") === "on";
  if (enabled && hours.length === 0) redirect("/admin/monitoramento?erro=horarios");
  await saveSchedule({ enabled, hours: [...new Set(hours)].sort((a, b) => a - b), timezone: TIMEZONE }, user.id);
  await audit(user.id, "alterar_agenda", "monitoramento", null, { enabled, hours });
  revalidatePath("/", "layout");
  redirect("/admin/monitoramento?ok=agenda");
}

export type CheckState = {
  ok: boolean;
  message: string;
  result?: {
    url: string;
    httpStatus: number;
    title: string;
    isCall: boolean;
    callType: string;
    language: string | null;
    deadline: string | null;
    deadlineSnippet: string | null;
    ambiguous: boolean;
    candidates: string[];
    apc: string;
    submissionUrl: string | null;
  };
  savedCallId?: number | null;
  created?: boolean;
};

/**
 * Verificação manual de um endereço: lê a página (respeitando robots.txt) e mostra o que o extrator
 * identifica. Opcionalmente registra a chamada na fila de revisão (nunca publica diretamente,
 * a menos que todas as evidências estejam presentes e a página seja indicada como oficial).
 */
export async function checkUrlAction(_prev: CheckState, form: FormData): Promise<CheckState> {
  const user = await requirePermission("monitor.run");
  const url = String(form.get("url") ?? "").trim();
  if (!isHttpUrl(url)) return { ok: false, message: "Informe um endereço completo, começando com https://" };
  const save = form.get("save") === "on";
  const official = form.get("official") === "on";
  const journalId = Number(form.get("journalId")) || null;
  const fetcher = new PoliteFetcher({ minIntervalMs: 0 });
  let page;
  try {
    page = await fetcher.get(url);
  } catch (err) {
    const e = err as FetchError;
    const why =
      e instanceof FetchError && e.kind === "robots"
        ? "O site não permite acesso automatizado a esta página (robots.txt). Consulte-a manualmente e use “Cadastrar chamada”."
        : `Não foi possível ler a página: ${e.message}`;
    return { ok: false, message: why };
  }
  const ex = extractCall({ html: page.body, url: page.finalUrl });
  const result = {
    url: page.finalUrl,
    httpStatus: page.status,
    title: ex.title,
    isCall: ex.isCall,
    callType: ex.callType,
    language: ex.pageLanguage || null,
    deadline: ex.deadline.deadline,
    deadlineSnippet: ex.deadline.deadlineSnippet,
    ambiguous: ex.deadline.ambiguous,
    candidates: ex.deadline.candidates.slice(0, 6).map((c) => `${c.iso}${c.extended ? " (prorrogação)" : ""}${c.abstractOnly ? " (resumo)" : ""}`),
    apc: ex.apc.status,
    submissionUrl: ex.submissionUrl,
  };
  if (!save) return { ok: true, message: "Página analisada. Nada foi gravado.", result };

  const base = await manualSource();
  const source = { ...base, official, journalId, url: page.finalUrl };
  const lines = (await db.select().from(researchLines).where(eq(researchLines.active, true))).map((l) => ({ slug: l.slug, keywords: l.keywords }));
  const r = await processCandidate({ url: page.finalUrl, html: page.body, source, httpStatus: page.status }, { runId: null, lines, fetcher, log: () => {} });
  await audit(user.id, "verificacao_manual", "chamadas", r.callId, { url: page.finalUrl, official });
  revalidatePath("/", "layout");
  return {
    ok: true,
    message: r.created ? "Chamada registrada. Revise-a na fila antes de publicar." : r.callId ? "Esta chamada já estava cadastrada; os dados foram verificados novamente." : "Nada foi registrado.",
    result,
    savedCallId: r.callId,
    created: r.created,
  };
}

export type SearchState = { ok: boolean; message: string; results: { title: string; link: string; snippet?: string }[] };

export async function webSearchAction(_prev: SearchState, form: FormData): Promise<SearchState> {
  const user = await requirePermission("monitor.run");
  const q = String(form.get("q") ?? "").trim().slice(0, 200);
  if (!q) return { ok: false, message: "Digite os termos da busca.", results: [] };
  if (!searchConfigured()) return { ok: false, message: "A busca na web requer a variável BRAVE_SEARCH_API_KEY, que não está configurada.", results: [] };
  try {
    const items = await searchWeb(q, 15);
    await audit(user.id, "busca_manual", "monitoramento", null, { q });
    return { ok: true, message: `${items.length} resultado(s). Analise cada link antes de registrá-lo.`, results: items.map((i) => ({ title: i.title, link: i.link, snippet: i.snippet })) };
  } catch (err) {
    return { ok: false, message: `A busca falhou: ${(err as Error).message}`, results: [] };
  }
}
