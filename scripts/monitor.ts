/**
 * Monitoramento pela linha de comando (usado pelo GitHub Actions, cron do servidor ou manualmente).
 *
 *   npm run monitor                 → executa todas as fontes ativas agora
 *   npm run monitor:tick            → executa somente se houver horário programado pendente (6h/12h/18h)
 *   npm run monitor:source -- 12    → executa apenas a fonte de id 12
 *   opções: --no-ai  --max-items 8  --budget-ms 240000
 */
import "./_env";
import { closeDatabase } from "@/db";
import { runMonitor, tick } from "@/lib/monitor/runner";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const useAi = !process.argv.includes("--no-ai");
  const budget = arg("budget-ms") ? Number(arg("budget-ms")) : process.env.MONITOR_TIME_BUDGET_MS ? Number(process.env.MONITOR_TIME_BUDGET_MS) : null;
  let summary;
  if (process.argv.includes("--tick")) {
    summary = await tick({ timeBudgetMs: budget });
  } else if (process.argv.includes("--source")) {
    const id = Number(arg("source"));
    if (!id) throw new Error("Informe o id da fonte: npm run monitor:source -- <id>");
    summary = await runMonitor({ trigger: "manual", sourceIds: [id], useAi, maxItemsPerSource: arg("max-items") ? Number(arg("max-items")) : undefined });
  } else {
    summary = await runMonitor({ trigger: "manual", useAi, timeBudgetMs: budget, maxItemsPerSource: arg("max-items") ? Number(arg("max-items")) : undefined });
  }
  console.log(JSON.stringify(summary, null, 2));
  if (summary.status === "falhou") process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
