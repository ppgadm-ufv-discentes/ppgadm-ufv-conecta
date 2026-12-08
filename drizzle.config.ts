import { defineConfig } from "drizzle-kit";

// `drizzle-kit generate` gera as migrações SQL a partir de src/db/schema.ts.
// Não é necessário banco conectado para gerar; as migrações são aplicadas por scripts/migrate.ts.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
