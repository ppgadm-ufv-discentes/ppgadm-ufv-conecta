import Link from "next/link";
import { FavButton, LoadStoredIds, LS, TrackSummary } from "@/components/concursos/LocalTools";
import { StageTag } from "@/components/concursos/shared";
import { DateText, PageHeader } from "@/components/ui";
import { getConcursosByIds } from "@/lib/concursos/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Favoritos e acompanhamento" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function AcompanhamentoPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ids = String(sp.ids ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 50);
  const rows = ids.length ? await getConcursosByIds(ids) : [];
  rows.sort((a, b) => (a.registrationEnd ?? "9999").localeCompare(b.registrationEnd ?? "9999"));
  return (
    <>
      <PageHeader
        title="Favoritos e acompanhamento"
        crumbs={[{ href: "/concursos", label: "Concursos e carreiras" }, { label: "Favoritos e acompanhamento" }]}
        lead="Sua área pessoal: concursos favoritos, situação de cada inscrição e anotações. Tudo fica guardado apenas neste navegador."
      />
      <div className="container">
        <LoadStoredIds storeKey={LS.favoritos} basePath="/concursos/acompanhamento" hasIds={ids.length > 0} />
        {rows.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Concurso</th>
                  <th scope="col">Etapa</th>
                  <th scope="col">Inscrições até</th>
                  <th scope="col">Provas</th>
                  <th scope="col">Minha situação</th>
                  <th scope="col">
                    <span className="visually-hidden">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/concursos/${c.slug}`}>
                        <strong>{c.institution}</strong>
                      </Link>
                      <div className="small">{c.title}</div>
                    </td>
                    <td>
                      <StageTag stage={c.stage} confirmed={c.confirmedOfficial} />
                    </td>
                    <td>
                      <DateText iso={c.registrationEnd} />
                    </td>
                    <td>
                      <DateText iso={c.examDate} />
                    </td>
                    <td>
                      <TrackSummary id={c.id} />
                    </td>
                    <td>
                      <FavButton id={c.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {ids.length > 0 && (
          <p className="small">
            Exportar favoritos: <a href={`/api/concursos/favoritos?ids=${ids.join(",")}&formato=csv`}>CSV</a> · <a href={`/api/concursos/favoritos?ids=${ids.join(",")}&formato=xlsx`}>Excel</a> ·{" "}
            <a href={`/api/concursos/favoritos?ids=${ids.join(",")}&formato=pdf`}>PDF</a>
          </p>
        )}
      </div>
    </>
  );
}
