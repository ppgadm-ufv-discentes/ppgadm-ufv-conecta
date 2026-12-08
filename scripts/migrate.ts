import "./_env";
import { closeDatabase, databaseKind, resolveDatabaseUrl } from "@/db";
import { runMigrations } from "@/db/migrate";

async function main() {
  console.log(`Aplicando migrações em ${resolveDatabaseUrl().replace(/:\/\/[^@]+@/, "://***@")} (${databaseKind()})...`);
  await runMigrations();
  console.log("Migrações aplicadas.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
