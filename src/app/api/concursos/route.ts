import { toCsv, toPdf, toXlsx } from "@/lib/concursos/export";
import { parseConcursoFilters } from "@/lib/concursos/filters";
import { bumpUsage, searchConcursos } from "@/lib/concursos/queries";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Lista pública de concursos conferidos, com os mesmos filtros da página /concursos.
 *  ?formato=json (padrão) | csv | xlsx | pdf
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const sp: Record<string, string | string[]> = {};
  for (const k of new Set(u.searchParams.keys())) {
    const all = u.searchParams.getAll(k);
    sp[k] = all.length > 1 ? all : all[0];
  }
  const rows = await searchConcursos(parseConcursoFilters(sp));
  const formato = u.searchParams.get("formato") ?? "json";
  const site = siteUrl().replace(/\/$/, "");
  void bumpUsage(`concursos:export:${formato}`);
  const stamp = new Date().toISOString().slice(0, 10);
  if (formato === "csv")
    return new Response(toCsv(rows, site), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="concursos-${stamp}.csv"` } });
  if (formato === "xlsx")
    return new Response(Buffer.from(toXlsx(rows, site)), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="concursos-${stamp}.xlsx"` },
    });
  if (formato === "pdf")
    return new Response(Buffer.from(await toPdf(rows, site, "Lista filtrada")), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="concursos-${stamp}.pdf"` } });
  return Response.json({
    aviso: "Dados de editais extraídos automaticamente e conferidos pela representação discente do PPGADM/UFV. O edital oficial prevalece.",
    total: rows.length,
    itens: rows.map((c) => ({
      id: c.id,
      url: `${site}/concursos/${c.slug}`,
      instituicao: c.institution,
      titulo: c.title,
      natureza: c.nature,
      esfera: c.sphere,
      uf: c.uf,
      municipio: c.municipality,
      edital: c.editalNumber ? `${c.editalNumber}/${c.editalYear ?? ""}` : null,
      etapa: c.stage,
      confirmadoNoEditalOficial: c.confirmedOfficial,
      carreiras: c.careers,
      vagas: c.vacancies,
      cadastroReserva: c.reserveList,
      remuneracaoBasicaMin: c.salaryMin,
      remuneracaoBasicaMax: c.salaryMax,
      inscricoesInicio: c.registrationStart,
      inscricoesFim: c.registrationEnd,
      isencaoAte: c.exemptionEnd,
      provas: c.examDate,
      banca: c.organizer,
      compatibilidadeAdministracao: c.admLevel,
      editalUrl: c.editalUrl,
      paginaOficial: c.officialUrl,
      ultimaVerificacao: c.lastVerifiedAt,
    })),
  });
}
