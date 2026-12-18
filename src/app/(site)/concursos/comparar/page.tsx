import Link from "next/link";
import type { ReactNode } from "react";
import { CompareButton, LoadStoredIds, LS } from "@/components/concursos/LocalTools";
import { CompatTag, natureLabel, salaryRange, StageTag } from "@/components/concursos/shared";
import { DateText, PageHeader, V } from "@/components/ui";
import { CAREERS, EDUCATION, REGIMES } from "@/lib/concursos/catalog";
import { adminCompatLevel } from "@/lib/concursos/compat";
import { compatInput, getConcursosByIds } from "@/lib/concursos/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Comparar concursos" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CompararPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ids = String(sp.ids ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 4);
  const rows = ids.length ? await getConcursosByIds(ids) : [];
  const ordered = ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is NonNullable<typeof r> => !!r);
  const line = (label: string, f: (c: (typeof ordered)[number]) => ReactNode) => (
    <tr>
      <th scope="row">{label}</th>
      {ordered.map((c) => (
        <td key={c.id}>{f(c)}</td>
      ))}
    </tr>
  );
  return (
    <>
      <PageHeader title="Comparar concursos" crumbs={[{ href: "/concursos", label: "Concursos e carreiras" }, { label: "Comparar" }]} lead="Até quatro seleções lado a lado. A lista fica guardada no seu navegador." />
      <div className="container">
        <LoadStoredIds storeKey={LS.comparar} basePath="/concursos/comparar" hasIds={ids.length > 0} />
        {ordered.length > 0 && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  {ordered.map((c) => (
                    <th scope="col" key={c.id}>
                      <Link href={`/concursos/${c.slug}`}>{c.institution}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {line("Seleção", (c) => c.title)}
                {line("Tipo", (c) => natureLabel(c.nature))}
                {line("Etapa", (c) => <StageTag stage={c.stage} confirmed={c.confirmedOfficial} />)}
                {line("Carreira", (c) => c.careers.map((k) => CAREERS[k] ?? k).join("; "))}
                {line("Local", (c) => <V value={[c.municipality, c.uf].filter(Boolean).join("/") || null} />)}
                {line("Vagas", (c) => <V value={c.vacancies ?? (c.reserveList ? "Cadastro de reserva" : null)} />)}
                {line("Remuneração básica", (c) => <V value={salaryRange(c.salaryMin, c.salaryMax)} />)}
                {line("Retribuição por titulação", (c) => <V value={c.titleBonusText ? <span className="small">{c.titleBonusText}</span> : null} />)}
                {line("Benefícios", (c) => <V value={c.benefits ? <span className="small">{c.benefits}</span> : null} />)}
                {line("Escolaridade mínima", (c) => <V value={c.minEducation ? EDUCATION[c.minEducation] : null} />)}
                {line("Vínculo", (c) => <V value={c.regime ? REGIMES[c.regime] : null} />)}
                {line("Carga horária", (c) => <V value={c.weeklyHours ? `${c.weeklyHours} h${c.exclusiveDedication ? " (DE)" : ""}` : null} />)}
                {line("Taxa", (c) => <V value={c.feeText} />)}
                {line("Inscrições até", (c) => <DateText iso={c.registrationEnd} />)}
                {line("Provas", (c) => <DateText iso={c.examDate} />)}
                {line("Etapas", (c) => <V value={c.stagesText} />)}
                {line("Compatibilidade com Administração", (c) => <CompatTag level={adminCompatLevel(compatInput(c))} />)}
                {line("", (c) => <CompareButton id={c.id} />)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
