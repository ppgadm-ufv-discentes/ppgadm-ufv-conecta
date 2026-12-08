/**
 * npm run restore -- arquivo.json [--replace]
 * Restaura um backup JSON. Com --replace, APAGA todo o conteúdo atual antes de restaurar.
 * Rode `npm run db:migrate` antes, no banco de destino.
 */
import "./_env";
import fs from "node:fs";
import { closeDatabase } from "@/db";
import { restoreAll, type BackupFile } from "@/lib/backup";

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Informe o arquivo de backup: npm run restore -- backups/arquivo.json [--replace]");
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as BackupFile;
  await restoreAll(data, { replace: process.argv.includes("--replace") });
  console.log("Restauração concluída.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
