"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { concursos, sources } from "@/db/schema";
import { audit, requirePermission } from "@/lib/auth/session";
import { processConcursoCandidate } from "@/lib/concursos/pipeline";
import { FetchError, PoliteFetcher } from "@/lib/monitor/http";
import { isMonitorRunning, runMonitor } from "@/lib/monitor/runner";
import { isHttpUrl } from "@/lib/text";
import { revalidatePath } from "next/cache";
import { history } from "@/db/schema";
import { canPublish } from "@/lib/admin/access";
import { getResource } from "@/lib/admin/resources";

/** Busca manual: executa só as fontes de concursos (em segundo plano, após a resposta). */
export async function runConcursosAction() {
  const user = await requirePermission("monitor.run");
  if (await isMonitorRunning()) redirect("/admin/concursos-monitor?erro=em-andamento");
  const ids = (await db.select({ id: sources.id }).from(sources).where(and(eq(sources.target, "concursos"), eq(sources.active, true)))).map((s) => s.id);
  if (!ids.length) redirect("/admin/concursos-monitor?erro=sem-fontes");
  const budget = Number(process.env.CRON_TIME_BUDGET_MS ?? 240_000) || 240_000;
  after(async () => {
    try {
      await runMonitor({ trigger: "manual", userId: user.id, sourceIds: ids, watchConcursos: true, timeBudgetMs: budget });
    } catch (err) {
      console.error("[concursos/run]", err);
    }
  });
  await audit(user.id, "executar_monitoramento", "concursos", null);
  redirect("/admin/concursos-monitor?ok=executando");
}

async function manualConcursoSource() {
  const KEY = "manual:concursos";
  const [found] = await db.select().from(sources).where(eq(sources.url, KEY));
  if (found) return found;
  const [created] = await db
    .insert(sources)
    .values({ name: "Concursos — verificação manual pelo painel", kind: "html", mode: "single", url: KEY, target: "concursos", active: false, official: false, notes: "Registro técnico: agrupa endereços de concursos verificados manualmente." })
    .returning();
  return created;
}

/** Lê uma página oficial informada pela equipe e cria (ou atualiza) o concurso para conferência. */
export async function checkConcursoUrlAction(form: FormData) {
  const user = await requirePermission("radar.review");
  const url = String(form.get("url") ?? "").trim();
  if (!isHttpUrl(url)) redirect("/admin/concursos-monitor?erro=url");
  const source = await manualConcursoSource();
  const fetcher = new PoliteFetcher({ minIntervalMs: 500 });
  let id: number | null = null;
  try {
    const page = await fetcher.get(url);
    const r = await processConcursoCandidate({ url: page.finalUrl, html: page.body, source }, { fetcher, runId: null });
    id = r.id;
    if (!id) redirect(`/admin/concursos-monitor?erro=${encodeURIComponent(r.skipped ?? "ignorado")}`);
  } catch (err) {
    if ((err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw err;
    const msg = err instanceof FetchError ? err.message : (err as Error).message;
    redirect(`/admin/concursos-monitor?erro=${encodeURIComponent(msg.slice(0, 200))}`);
  }
  await audit(user.id, "verificar_url", "concursos", id);
  redirect(`/admin/concursos/${id}`);
}

/** Ações rápidas da lista: publicar (só registros conferidos), destacar, arquivar e reabrir. */
export async function manageConcursoAction(form: FormData) {
  const user = await requirePermission("radar.review");
  const back = (q: string): never => redirect(`/admin/concursos-monitor?${q}#gerenciar`);
  if (!canPublish(user, getResource("concursos")!)) back("erro=permissao");
  const id = Number(form.get("concursoId"));
  const op = String(form.get("operacao") ?? "");
  const [c] = Number.isInteger(id) ? await db.select().from(concursos).where(eq(concursos.id, id)) : [];
  if (!c) return back("erro=nao-encontrado");
  const now = new Date();
  const patch: Partial<typeof concursos.$inferInsert> = { updatedAt: now };
  if (op === "publicar") {
    if (!c.confirmedOfficial) back("erro=nao-conferido");
    Object.assign(patch, { status: "publicado", approvedBy: user.id, approvedAt: now, reviewReasons: [] });
  } else if (op === "destacar") patch.featured = true;
  else if (op === "remover-destaque") patch.featured = false;
  else if (op === "arquivar") Object.assign(patch, { status: "arquivado", featured: false });
  else return back("erro=operacao");
  await db.update(concursos).set(patch).where(eq(concursos.id, id));
  const type = op === "publicar" ? "publicada" : op === "arquivar" ? "status_alterado" : "editada";
  await db.insert(history).values({ entity: "concurso", entityId: id, changeType: type, oldValue: c.status as never, newValue: (patch.status ?? c.status) as never, userId: user.id, note: `Painel: ${op.replace("-", " ")}` });
  await audit(user.id, op.replace("-", "_"), "concursos", id);
  revalidatePath("/", "layout");
  back("ok=gerenciado");
}

/** Marca um registro como duplicado (descartado), mantendo o outro. */
export async function discardDuplicateAction(form: FormData) {
  const user = await requirePermission("radar.review");
  const id = Number(form.get("concursoId"));
  if (!Number.isInteger(id)) redirect("/admin/concursos-monitor");
  await db.update(concursos).set({ status: "descartado", reviewReasons: ["Descartado como duplicado"], updatedAt: new Date() }).where(eq(concursos.id, id));
  await audit(user.id, "descartar_duplicado", "concursos", id);
  redirect("/admin/concursos-monitor?ok=descartado#duplicados");
}
