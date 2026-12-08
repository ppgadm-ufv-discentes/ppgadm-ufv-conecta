/**
 * Boletim "PPGADM em Agenda".
 *   npm run newsletter -- --period semanal          → gera a edição (sem enviar)
 *   npm run newsletter -- --period mensal --send    → gera e envia aos inscritos confirmados
 * O envio só ocorre com serviço de e-mail configurado (EMAIL_PROVIDER/EMAIL_FROM + credenciais).
 */
import "./_env";
import { closeDatabase } from "@/db";
import { generateAndSend } from "@/lib/newsletter/generate";

async function main() {
  const i = process.argv.indexOf("--period");
  const period = (i >= 0 ? process.argv[i + 1] : "semanal") as "semanal" | "mensal";
  if (period !== "semanal" && period !== "mensal") throw new Error("--period deve ser semanal ou mensal");
  const r = await generateAndSend(period, { send: process.argv.includes("--send") });
  console.log(`Edição ${r.edition.id} gerada: "${r.edition.subject}"`);
  if (!r.emailEnabled) console.log("Envio desativado: serviço de e-mail não configurado.");
  else console.log(`Enviados: ${r.sent}; falhas: ${r.failed}; já recebidos nas últimas 20 h (pulados): ${r.skipped ?? 0}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
