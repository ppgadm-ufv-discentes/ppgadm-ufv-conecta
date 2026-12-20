import { adminCompatLevel } from "@/lib/concursos/compat";
import { opportunitiesCsv, opportunitiesXlsx, toPdf } from "@/lib/concursos/export";
import { parseOpportunityFilters } from "@/lib/concursos/filters";
import { filterOpportunities, sortOpportunities } from "@/lib/concursos/opportunities";
import { bumpUsage, compatInput, isOpen, loadOpportunities, type ConcursoListItem } from "@/lib/concursos/queries";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Lista pública de concursos conferidos, com os mesmos filtros da página /concursos.
 *  ?formato=json (padrão, um item por edital com a lista de cargos) | csv | xlsx (uma linha por cargo) | pdf
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const sp: Record<string, string | string[]> = {};
  for (const k of new Set(u.searchParams.keys())) {
    const all = u.searchParams.getAll(k);
    sp[k] = all.length > 1 ? all : all[0];
  }
  const f = parseOpportunityFilters(sp);
  const items = sortOpportunities(filterOpportunities(await loadOpportunities(), f), f.ordem);
  const rows: ConcursoListItem[] = [...new Map(items.map((o) => [o.c.id, o.c])).values()].map((c) => ({ ...c, admLevel: adminCompatLevel(compatInput(c)), profileLevel: null, derivedTags: [], open: isOpen(c) }));
  const formato = u.searchParams.get("formato") ?? "json";
  const site = siteUrl().replace(/\/$/, "");
  void bumpUsage(`concursos:export:${formato}`);
  const stamp = new Date().toISOString().slice(0, 10);
  if (formato === "csv")
    return new Response(opportunitiesCsv(items, site), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="concursos-${stamp}.csv"` } });
  if (formato === "xlsx")
    return new Response(Buffer.from(opportunitiesXlsx(items, site)), {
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
      cargos: items
        .filter((o) => o.c.id === c.id && !o.undetailed)
        .map((o) => ({ cargo: o.p.title, codigo: o.p.code ?? null, requisitos: o.requirement, titulacaoMinima: o.title.minimum, vagasImediatas: o.vacancies, cadastroReserva: o.reserve, vencimentoBasico: o.salary, taxa: o.fee })),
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
