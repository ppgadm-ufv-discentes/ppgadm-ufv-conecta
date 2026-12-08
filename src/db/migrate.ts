/**
 * Aplica as migrações SQL versionadas da pasta /drizzle (geradas com `npm run db:generate`).
 * Funciona tanto com PostgreSQL quanto com PGlite.
 */
import path from "node:path";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { migrate as migratePostgres } from "drizzle-orm/postgres-js/migrator";
import { databaseKind, rawDatabase } from "./index";

export async function runMigrations(folder = path.resolve(process.cwd(), "drizzle")) {
  const real = rawDatabase();
  if (databaseKind() === "pglite") await migratePglite(real as never, { migrationsFolder: folder });
  else await migratePostgres(real, { migrationsFolder: folder });
}
