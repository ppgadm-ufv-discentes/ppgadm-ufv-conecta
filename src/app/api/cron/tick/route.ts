import { after } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { tick } from "@/lib/monitor/runner";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Disparado de hora em hora por um agendador externo. Só executa o monitoramento quando há um
 * horário programado pendente (padrão: 6h, 12h e 18h de Brasília); nos demais casos responde "ignorada".
 * Execuções longas continuam na chamada seguinte (as fontes já verificadas no horário são puladas).
 *
 * Com `?async=1` a resposta (202) é imediata e a execução continua em segundo plano — use com
 * agendadores que encerram a conexão em poucos segundos (cron-job.org, pg_net do Supabase).
 * O resultado fica registrado em /admin/monitoramento.
 */
async function handle(req: Request) {
  const auth = checkCronAuth(req);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const budget = Number(process.env.CRON_TIME_BUDGET_MS ?? 240_000);
  const timeBudgetMs = Number.isFinite(budget) && budget > 0 ? budget : 240_000;

  if (new URL(req.url).searchParams.get("async") === "1") {
    after(async () => {
      try {
        await tick({ timeBudgetMs, trigger: "agendado" });
      } catch (err) {
        console.error("[cron/tick async]", err);
      }
    });
    return Response.json({ accepted: true, message: "Verificação iniciada em segundo plano. Acompanhe em /admin/monitoramento." }, { status: 202 });
  }

  const logs: string[] = [];
  try {
    const summary = await tick({ timeBudgetMs, trigger: "agendado", log: (m) => logs.push(m) });
    return Response.json({ ...summary, log: logs.slice(-50) });
  } catch (err) {
    console.error("[cron/tick]", err);
    return Response.json({ error: (err as Error).message, log: logs.slice(-50) }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
