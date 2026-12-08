/**
 * Diagnóstico de uma página: mostra o que o extrator identifica (sem gravar nada no banco).
 *   npm run monitor:test-url -- https://revista.exemplo.br/index.php/rev/announcement/view/10 [--congress]
 */
import "./_env";
import { detectCongressDates } from "@/lib/monitor/congress";
import { extractCall, parseHtml } from "@/lib/monitor/extract";
import { PoliteFetcher } from "@/lib/monitor/http";

async function main() {
  const url = process.argv.slice(2).find((a) => /^https?:\/\//.test(a));
  if (!url) throw new Error("Informe a URL");
  const res = await new PoliteFetcher({ minIntervalMs: 500 }).get(url);
  console.log(`HTTP ${res.status} ${res.finalUrl} (${res.body.length} bytes)`);
  if (process.argv.includes("--congress")) {
    const page = parseHtml(res.body, res.finalUrl);
    console.log(JSON.stringify(detectCongressDates(page.mainText || page.text), null, 2));
    if (process.argv.includes("--text")) console.log((page.mainText || page.text).slice(0, 6000));
    return;
  }
  const ex = extractCall({ html: res.body, url: res.finalUrl });
  console.log({
    title: ex.title,
    isCall: ex.isCall,
    callType: ex.callType,
    language: ex.pageLanguage,
    deadline: ex.deadline.deadline,
    deadlineSnippet: ex.deadline.deadlineSnippet,
    opening: ex.deadline.opening,
    ambiguous: ex.deadline.ambiguous,
    candidates: ex.deadline.candidates,
    apc: ex.apc,
    submissionUrl: ex.submissionUrl,
  });
  if (process.argv.includes("--text")) console.log((ex.page.mainText || ex.page.text).slice(0, 30000));
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exitCode = 1;
});
