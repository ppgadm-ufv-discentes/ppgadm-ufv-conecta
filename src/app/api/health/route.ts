import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSchedule } from "@/lib/monitor/schedule";
import { lastMonitorRun } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * Verificação de saúde para monitores de disponibilidade (ex.: UptimeRobot).
 * "monitoramento: atrasado" indica que nenhuma execução terminou nas últimas 8 horas com o agendamento ativo.
 */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
  } catch {
    return Response.json({ status: "erro", banco: "indisponível" }, { status: 503 });
  }
  const [run, sched] = await Promise.all([lastMonitorRun(), getSchedule()]);
  const last = run?.finishedAt ?? run?.startedAt ?? null;
  const stale = sched.enabled && (!last || Date.now() - last.getTime() > 8 * 3600_000);
  return Response.json(
    { status: "ok", banco: "ok", monitoramento: sched.enabled ? (stale ? "atrasado" : "em dia") : "desativado", ultimaExecucao: last?.toISOString() ?? null, ultimaSituacao: run?.status ?? null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
