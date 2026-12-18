import { adminCompatLevel } from "@/lib/concursos/compat";
import { toCsv, toPdf, toXlsx } from "@/lib/concursos/export";
import { compatInput, getConcursosByIds, isOpen, type ConcursoListItem } from "@/lib/concursos/queries";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Exporta os concursos informados em ?ids= (favoritos guardados no navegador). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const ids = (u.searchParams.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 50);
  const rows: ConcursoListItem[] = (await getConcursosByIds(ids)).map((c) => ({ ...c, admLevel: adminCompatLevel(compatInput(c)), profileLevel: null, derivedTags: [], open: isOpen(c) }));
  const site = siteUrl().replace(/\/$/, "");
  const f = u.searchParams.get("formato");
  if (f === "xlsx") return new Response(Buffer.from(toXlsx(rows, site)), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="concursos-favoritos.xlsx"' } });
  if (f === "pdf") return new Response(Buffer.from(await toPdf(rows, site, "Meus favoritos")), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="concursos-favoritos.pdf"' } });
  return new Response(toCsv(rows, site), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="concursos-favoritos.csv"' } });
}
