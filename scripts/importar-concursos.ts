/**
 * Importa concursos de um arquivo JSON ou CSV pela linha de comando.
 *   tsx scripts/importar-concursos.ts arquivo.json               só mostra a prévia
 *   tsx scripts/importar-concursos.ts arquivo.json --gravar      grava para conferência
 *   tsx scripts/importar-concursos.ts arquivo.json --publicar    grava e publica (dados já conferidos nos editais)
 */
import "./_env";
import { basename } from "node:path";
import { readFileSync } from "node:fs";
import { closeDatabase } from "../src/db";
import { applyImport, importTotals, parseImport, planImport } from "../src/lib/concursos/import";

async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error("Informe o arquivo.");
  const parsed = parseImport(readFileSync(file, "utf8"), file);
  console.log("Totais:", JSON.stringify(importTotals(parsed.editais)), "repetidos:", parsed.duplicates);
  if (parsed.errors.length) throw new Error(parsed.errors.join("\n"));
  if (flag !== "--gravar" && flag !== "--publicar") {
    for (const p of await planImport(parsed)) console.log(`${p.action}: ${p.label} (${p.positions} cargos, ${p.vacancies ?? "não informado"} vagas imediatas)${p.conflicts.length ? ` divergências: ${p.conflicts.map((c) => c.field).join(", ")}` : ""}`);
    return;
  }
  const { ids, ...r } = await applyImport(parsed, { origin: basename(file), publish: flag === "--publicar" });
  console.log("Resultado:", JSON.stringify(r), "registros:", ids.join(","));
}

main()
  .then(() => closeDatabase())
  .catch(async (err) => {
    console.error((err as Error).message);
    await closeDatabase();
    process.exit(1);
  });
