/**
 * npm run monitor:report — relatório textual do que o monitoramento coletou
 * (chamadas, oportunidades, datas de congressos e erros da última execução).
 */
import "./_env";
import { desc, eq } from "drizzle-orm";
import { closeDatabase, db } from "@/db";
import { calls, congresses, monitorErrors, monitorRuns, opportunities } from "@/db/schema";

async function main() {
  const [run] = await db.select().from(monitorRuns).orderBy(desc(monitorRuns.id)).limit(1);
  if (run) console.log(`Última execução #${run.id} (${run.trigger}) ${run.startedAt.toISOString()} — ${run.status}; fontes ${run.sourcesChecked}, itens ${run.itemsFound}, novos ${run.itemsNew}, erros ${run.errorsCount}\n`);
  for (const x of await db.select().from(calls).orderBy(calls.status)) {
    console.log(
      `CHAMADA [${x.status}] ${x.titleOriginal}\n   tipo=${x.callType} prazo=${x.deadline ?? "-"} abertura=${x.openingDate ?? "-"} idioma=${x.pageLanguage} taxa=${x.apcStatus} áreas=${x.areas.join(",")} aderência=${x.adherenceScore}\n   ${x.callUrl}${x.reviewReasons.length ? `\n   revisão: ${x.reviewReasons.join(" | ")}` : ""}${x.evidence.deadlineSnippet ? `\n   trecho: ${x.evidence.deadlineSnippet}` : ""}`,
    );
  }
  for (const x of await db.select().from(opportunities)) console.log(`OPORTUNIDADE [${x.status}] ${x.title} (${x.kind}) prazo=${x.deadline ?? "-"}\n   ${x.officialUrl}`);
  for (const x of await db.select().from(congresses)) console.log(`CONGRESSO [${x.status}] ${x.acronym ?? x.name} detectado=${JSON.stringify(x.detected ?? {})}`);
  if (run) for (const x of await db.select().from(monitorErrors).where(eq(monitorErrors.runId, run.id))) console.log(`ERRO ${x.errorType} ${x.httpStatus ?? ""} ${x.url ?? ""}: ${x.message}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
