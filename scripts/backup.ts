/**
 * npm run backup [-- --out backups/arquivo.json] [--with-secrets]
 * Gera um backup JSON completo. Por padrão os hashes de senha são omitidos;
 * use --with-secrets para um backup restaurável com as contas (guarde-o criptografado).
 */
import "./_env";
import fs from "node:fs";
import path from "node:path";
import { closeDatabase } from "@/db";
import { exportAll } from "@/lib/backup";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const out = path.resolve(arg("out") ?? path.join("backups", `ppgadm-conecta-${stamp}.json`));
  const data = await exportAll({ includeSecrets: process.argv.includes("--with-secrets") });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(data));
  const counts = Object.entries(data.tables).map(([k, v]) => `${k}=${v.length}`).join(" ");
  console.log(`Backup gravado em ${out}\n${counts}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
