/** Remove todos os registros marcados como demonstrativos (isDemo = true) e a conta de demonstração. */
import "./_env";
import { closeDatabase } from "@/db";
import { clearDemoData } from "@/lib/demo";

async function main() {
  const counts = await clearDemoData();
  for (const [name, n] of Object.entries(counts)) console.log(`${name}: ${n} removido(s)`);
  console.log("Dados demonstrativos removidos.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
