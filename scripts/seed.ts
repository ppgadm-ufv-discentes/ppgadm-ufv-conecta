/**
 * npm run db:seed        → dados reais iniciais (idempotente)
 * npm run db:seed:demo   → também insere dados DEMONSTRATIVOS marcados e uma conta local de teste
 */
import "./_env";
import path from "node:path";
import { closeDatabase } from "@/db";
import { seedBase, seedDemo } from "@/db/seed";

async function main() {
  await seedBase();
  if (process.argv.includes("--demo")) {
    await seedDemo(console.log, { adminPasswordFile: path.resolve("data", "credenciais-demo.txt") });
  }
  console.log("Carga inicial concluída.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
