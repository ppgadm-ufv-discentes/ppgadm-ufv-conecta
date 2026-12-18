import type { MetadataRoute } from "next";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { calls, commissions, concursos, congresses, defenses, events, journals, news } from "@/db/schema";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

const STATIC = [
  "",
  "/calendario",
  "/defesas",
  "/oportunidades",
  "/oportunidades/chamadas",
  "/oportunidades/periodicos",
  "/oportunidades/classificacao",
  "/congressos",
  "/formacao",
  "/grupos",
  "/laboratorios",
  "/editais",
  "/concursos",
  "/concursos/como-funciona",
  "/representacao",
  "/internacionalizacao",
  "/sobre",
  "/noticias",
  "/boletim",
  "/sugerir",
  "/privacidade",
  "/acessibilidade",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const out: MetadataRoute.Sitemap = STATIC.map((p) => ({ url: `${base}${p}`, changeFrequency: "daily", priority: p === "" ? 1 : 0.7 }));
  try {
    const [ev, df, cl, js, cg, ns, cm] = await Promise.all([
      db.select({ slug: events.slug, updatedAt: events.updatedAt }).from(events).where(and(eq(events.status, "publicado"), eq(events.isDemo, false))),
      db.select({ slug: defenses.slug, updatedAt: defenses.updatedAt }).from(defenses).where(and(inArray(defenses.status, ["aprovada", "realizada"]), eq(defenses.isDemo, false))),
      db.select({ slug: calls.slug, updatedAt: calls.updatedAt }).from(calls).where(and(eq(calls.status, "confirmada"), eq(calls.isDemo, false))),
      db.select({ id: journals.id, updatedAt: journals.updatedAt }).from(journals),
      db.select({ slug: congresses.slug, updatedAt: congresses.updatedAt }).from(congresses).where(eq(congresses.isDemo, false)),
      db.select({ slug: news.slug, updatedAt: news.updatedAt }).from(news).where(and(eq(news.status, "publicado"), eq(news.isDemo, false))),
      db.select({ slug: commissions.slug }).from(commissions).where(and(eq(commissions.active, true), eq(commissions.isDemo, false))),
    ]);
    for (const e of ev) out.push({ url: `${base}/calendario/evento/${e.slug}`, lastModified: e.updatedAt });
    for (const d of df) out.push({ url: `${base}/defesas/${d.slug}`, lastModified: d.updatedAt });
    for (const c of cl) out.push({ url: `${base}/oportunidades/chamadas/${c.slug}`, lastModified: c.updatedAt });
    for (const j of js) out.push({ url: `${base}/oportunidades/periodicos/${j.id}`, lastModified: j.updatedAt });
    for (const c of cg) out.push({ url: `${base}/congressos/${c.slug}`, lastModified: c.updatedAt });
    for (const n of ns) out.push({ url: `${base}/noticias/${n.slug}`, lastModified: n.updatedAt });
    for (const c of cm) out.push({ url: `${base}/representacao/${c.slug}` });
    const cc = await db.select({ slug: concursos.slug, updatedAt: concursos.updatedAt }).from(concursos).where(and(eq(concursos.status, "publicado"), eq(concursos.isDemo, false)));
    for (const c of cc) out.push({ url: `${base}/concursos/${c.slug}`, lastModified: c.updatedAt });
  } catch {
    // Banco indisponível: devolve apenas as páginas fixas.
  }
  return out;
}
