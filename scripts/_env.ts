/** Carrega .env.local e .env (como o Next.js faz) para os scripts de linha de comando. */
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) {
    try {
      process.loadEnvFile(file);
    } catch {
      /* ignora linhas inválidas */
    }
  }
}
