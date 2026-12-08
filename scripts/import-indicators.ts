/**
 * Importa uma lista oficial de indicadores (CSV) pela linha de comando — alternativa ao painel
 * (Classificação > Importar base), útil para arquivos muito grandes.
 *
 *   npm run indicators:import -- --base SJR --year 2024 --file scimagojr2024.csv \
 *       --issn-col Issn --title-col Title --value-col "SJR Best Quartile" \
 *       --source-url https://www.scimagojr.com/journalrank.php
 *
 * Bases: ABDC | AJG | JCR | SJR | SPELL | SCIELO | QUALIS.
 * Opções: --eissn-col, --category-col, --delimiter ";" , --notes "texto".
 */
import "./_env";
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import { closeDatabase } from "@/db";
import { INDICATOR_BASES } from "@/lib/catalog";
import { appendImportRows, finishImport, startImport, type ImportRow } from "@/lib/classification/service";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const base = arg("base")?.toUpperCase();
  const file = arg("file");
  if (!base || !INDICATOR_BASES[base]) throw new Error(`--base deve ser uma de: ${Object.keys(INDICATOR_BASES).join(", ")}`);
  if (!file) throw new Error("Informe --file");
  const issnCol = arg("issn-col");
  const titleCol = arg("title-col");
  const valueCol = arg("value-col");
  if (!issnCol && !titleCol) throw new Error("Informe ao menos --issn-col ou --title-col");
  if (!valueCol && base !== "SCIELO") throw new Error("Informe --value-col");
  const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true, delimiter: arg("delimiter") ?? "" });
  if (parsed.errors.length) console.warn(`Avisos de leitura: ${parsed.errors.slice(0, 3).map((e) => e.message).join("; ")}`);
  const cols = parsed.meta.fields ?? [];
  for (const c of [issnCol, arg("eissn-col"), titleCol, valueCol, arg("category-col")]) {
    if (c && !cols.includes(c)) throw new Error(`Coluna "${c}" não encontrada. Colunas disponíveis: ${cols.join(" | ")}`);
  }
  const rows: ImportRow[] = parsed.data.map((r) => ({
    issn: issnCol ? r[issnCol] : null,
    eissn: arg("eissn-col") ? r[arg("eissn-col")!] : null,
    title: titleCol ? r[titleCol] : null,
    value: valueCol ? r[valueCol] : null,
    category: arg("category-col") ? r[arg("category-col")!] : null,
  }));
  const imp = await startImport({
    base,
    referenceYear: arg("year") ? Number(arg("year")) : null,
    sourceUrl: arg("source-url") ?? INDICATOR_BASES[base].officialUrl,
    fileName: path.basename(file),
    notes: arg("notes") ?? null,
  });
  let matched = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const r = await appendImportRows(imp.id, rows.slice(i, i + 2000));
    matched += r.matched;
    process.stdout.write(`\r${Math.min(i + 2000, rows.length)}/${rows.length} linhas`);
  }
  const res = await finishImport(imp.id);
  console.log(`\nImportação ${imp.id} (${base}) ativa: ${rows.length} linhas, ${matched} vinculadas a periódicos cadastrados. Classificações recalculadas: ${res.journals}.`);
}

main()
  .catch((e) => {
    console.error(e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
