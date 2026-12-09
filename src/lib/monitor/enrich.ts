/**
 * Enriquecimento de metadados de periódicos por APIs abertas e autorizadas:
 * - OpenAlex (https://docs.openalex.org) — editora, país, ISSNs, indicadores públicos;
 * - DOAJ (https://doaj.org/api/docs) — cobrança de APC, idiomas, licença;
 * - Crossref (https://api.crossref.org) — título e editora pelo ISSN.
 * Cada campo preenchido registra a fonte e a data da consulta (proveniência).
 * Campos já preenchidos manualmente não são sobrescritos.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { journals, type FieldProvenance, type IndexingEntry } from "@/db/schema";
import { normalizeIssn } from "@/lib/text";
import { PoliteFetcher } from "./http";

type OpenAlexSource = {
  id: string;
  display_name: string;
  issn_l?: string | null;
  issn?: string[] | null;
  host_organization_name?: string | null;
  country_code?: string | null;
  homepage_url?: string | null;
  is_in_doaj?: boolean;
  is_oa?: boolean;
  apc_usd?: number | null;
  summary_stats?: { "2yr_mean_citedness"?: number; h_index?: number; i10_index?: number };
  works_count?: number;
  cited_by_count?: number;
  updated_date?: string;
};

type DoajJournal = {
  id: string;
  bibjson: {
    title: string;
    pissn?: string;
    eissn?: string;
    publisher?: { name?: string; country?: string };
    language?: string[];
    apc?: { has_apc?: boolean; max?: { price: number; currency: string }[]; url?: string };
    ref?: { journal?: string };
  };
};

const COUNTRY: Record<string, string> = { BR: "Brasil", US: "Estados Unidos", GB: "Reino Unido", NL: "Países Baixos", DE: "Alemanha", ES: "Espanha", PT: "Portugal", AR: "Argentina", MX: "México", CO: "Colômbia", CL: "Chile", FR: "França", IT: "Itália", AU: "Austrália", CA: "Canadá", CH: "Suíça" };
const REGION_PT = new Intl.DisplayNames(["pt-BR"], { type: "region" });

/** Nome do país em português a partir do código ISO de duas letras (OpenAlex). */
export function countryName(code: string): string {
  const c = code.trim().toUpperCase();
  if (COUNTRY[c]) return COUNTRY[c];
  try {
    const name = REGION_PT.of(c);
    return name && name !== c ? name : c;
  } catch {
    return c;
  }
}
const LANG: Record<string, string> = { EN: "en", PT: "pt", ES: "es", FR: "fr", IT: "it", DE: "de" };

export type EnrichReport = { journalId: number; title: string; updated: string[]; warnings: string[] };

export async function enrichJournal(journalId: number, fetcher = new PoliteFetcher({ minIntervalMs: 1000 })): Promise<EnrichReport> {
  const [j] = await db.select().from(journals).where(eq(journals.id, journalId));
  if (!j) throw new Error("Periódico não encontrado");
  const report: EnrichReport = { journalId, title: j.title, updated: [], warnings: [] };
  const issns = [j.issn, j.eissn].filter(Boolean) as string[];
  if (!issns.length) {
    report.warnings.push("Sem ISSN cadastrado: enriquecimento automático não realizado");
    return report;
  }
  const now = new Date().toISOString();
  const provenance: FieldProvenance = { ...(j.provenance ?? {}) };
  const patch: Partial<typeof journals.$inferInsert> = {};
  const metrics = { ...(j.metrics ?? {}) };
  const indexing: IndexingEntry[] = [...(j.indexing ?? [])];
  const setIfEmpty = <K extends keyof typeof journals.$inferInsert>(key: K, value: (typeof journals.$inferInsert)[K], source: string, url: string) => {
    if (value == null || value === "") return;
    const current = (j as Record<string, unknown>)[key as string];
    const manual = /^(manual|cadastro manual)/i.test(provenance[key as string]?.source ?? "");
    if ((current == null || current === "" || provenance[key as string]) && !manual) {
      if (current !== value) {
        (patch as Record<string, unknown>)[key as string] = value;
        report.updated.push(`${String(key)} (${source})`);
      }
      provenance[key as string] = { source, url, fetchedAt: now };
    }
  };

  // ---------- OpenAlex ----------
  const mailto = process.env.OPENALEX_MAILTO ? `&mailto=${encodeURIComponent(process.env.OPENALEX_MAILTO)}` : "";
  const apiKey = process.env.OPENALEX_API_KEY ? `&api_key=${encodeURIComponent(process.env.OPENALEX_API_KEY)}` : "";
  let oa: OpenAlexSource | null = null;
  for (const issn of issns) {
    try {
      oa = await fetcher.getJson<OpenAlexSource>(`https://api.openalex.org/sources/issn:${issn}?select=id,display_name,issn_l,issn,host_organization_name,country_code,homepage_url,is_in_doaj,is_oa,apc_usd,summary_stats,works_count,cited_by_count,updated_date${mailto}${apiKey}`);
      break;
    } catch (e) {
      report.warnings.push(`OpenAlex (${issn}): ${(e as Error).message}`);
    }
  }
  if (oa) {
    const url = oa.id.replace("https://openalex.org/", "https://api.openalex.org/sources/");
    const oaIssns = (oa.issn ?? []).map((i) => normalizeIssn(i)).filter(Boolean) as string[];
    const mismatch = issns.filter((i) => !oaIssns.includes(i));
    if (mismatch.length) report.warnings.push(`ISSN não confirmado pelo OpenAlex: ${mismatch.join(", ")} (OpenAlex: ${oaIssns.join(", ") || "nenhum"})`);
    patch.openalexId = oa.id;
    setIfEmpty("publisher", oa.host_organization_name ?? null, "OpenAlex", url);
    if (oa.country_code) setIfEmpty("country", countryName(oa.country_code), "OpenAlex", url);
    setIfEmpty("homepageUrl", oa.homepage_url ?? null, "OpenAlex", url);
    const year = oa.updated_date ? Number(oa.updated_date.slice(0, 4)) : undefined;
    if (oa.summary_stats?.["2yr_mean_citedness"] != null)
      metrics["openalex_2yr_mean_citedness"] = { value: Number(oa.summary_stats["2yr_mean_citedness"].toFixed(3)), year, source: "OpenAlex (média de citações em 2 anos)", url };
    if (oa.summary_stats?.h_index != null) metrics["openalex_h_index"] = { value: oa.summary_stats.h_index, year, source: "OpenAlex (índice h)", url };
    if (oa.is_in_doaj && !indexing.some((i) => i.base === "DOAJ")) indexing.push({ base: "DOAJ", url: "https://doaj.org/search/journals", verifiedAt: now.slice(0, 10), note: "Indicado pelo OpenAlex" });
  }

  // ---------- DOAJ ----------
  let doaj: DoajJournal | null = null;
  for (const issn of issns) {
    try {
      const res = await fetcher.getJson<{ results?: DoajJournal[] }>(`https://doaj.org/api/search/journals/issn:${issn}`);
      if (res.results?.length) {
        doaj = res.results[0];
        break;
      }
    } catch (e) {
      report.warnings.push(`DOAJ (${issn}): ${(e as Error).message}`);
    }
  }
  if (doaj) {
    const url = `https://doaj.org/toc/${doaj.bibjson.eissn || doaj.bibjson.pissn}`;
    const idx = indexing.findIndex((i) => i.base === "DOAJ");
    const entry = { base: "DOAJ", url, verifiedAt: now.slice(0, 10) };
    if (idx >= 0) indexing[idx] = entry;
    else indexing.push(entry);
    if (doaj.bibjson.language?.length) setIfEmpty("languages", doaj.bibjson.language.map((l) => LANG[l] ?? l.toLowerCase()), "DOAJ", url);
    if (doaj.bibjson.apc) {
      const apc = doaj.bibjson.apc;
      const status = apc.has_apc ? "com_taxa" : "sem_taxa";
      const detail = apc.has_apc && apc.max?.length ? `APC máxima: ${apc.max.map((m) => `${m.price} ${m.currency}`).join(" / ")}` : apc.has_apc ? "Cobra APC (valor não informado no DOAJ)" : "Sem APC (DOAJ)";
      if (provenance.apcStatus?.source !== "manual") {
        patch.apcStatus = status;
        patch.apcDetails = detail;
        patch.apcSourceUrl = apc.url || url;
        provenance.apcStatus = { source: "DOAJ", url, fetchedAt: now };
        report.updated.push("apcStatus (DOAJ)");
      }
    }
    setIfEmpty("publisher", doaj.bibjson.publisher?.name ?? null, "DOAJ", url);
  }

  // ---------- Crossref (somente editora, se ainda vazia) ----------
  if (!patch.publisher && !j.publisher) {
    try {
      const cr = await fetcher.getJson<{ message?: { publisher?: string; title?: string } }>(`https://api.crossref.org/journals/${issns[0]}`);
      if (cr.message?.publisher) setIfEmpty("publisher", cr.message.publisher, "Crossref", `https://api.crossref.org/journals/${issns[0]}`);
    } catch (e) {
      report.warnings.push(`Crossref: ${(e as Error).message}`);
    }
  }

  await db
    .update(journals)
    .set({ ...patch, metrics, indexing, provenance, lastEnrichedAt: new Date(), updatedAt: new Date() })
    .where(eq(journals.id, journalId));
  return report;
}
