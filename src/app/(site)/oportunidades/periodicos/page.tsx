import Link from "next/link";
import type { ClassificationEvidence } from "@/db/schema";
import { Empty, LevelTag, Notice, PageHeader } from "@/components/ui";
import { INDICATOR_BASES, LEVELS } from "@/lib/catalog";
import { INDEX_LABEL, listJournals } from "@/lib/queries";

export const metadata = { title: "Periódicos e classificação estimada", description: "Periódicos monitorados com classificação estimada pela regra da Área 27 da CAPES (2025–2028) e evidências." };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function JournalsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const nivel = (Array.isArray(sp.nivel) ? sp.nivel : sp.nivel ? [sp.nivel] : []).filter((n) => LEVELS[n]);
  const q = typeof sp.q === "string" ? sp.q : "";
  const base = typeof sp.base === "string" ? sp.base : "";
  const escopo = typeof sp.escopo === "string" ? sp.escopo : "";
  const { ruleset, rows } = await listJournals({ q, nivel, base: base || undefined, escopo: escopo || undefined });
  return (
    <>
      <PageHeader
        title="Periódicos e classificação estimada"
        crumbs={[{ href: "/oportunidades", label: "Oportunidades científicas" }, { label: "Periódicos" }]}
        lead={`Classificação estimada com as regras de ${ruleset ? `${ruleset.area}, ${ruleset.cycle}` : "avaliação vigentes"}. Cada estrato indica o indicador decisivo, o ano e a fonte.`}
      />
      <div className="container">
        <Notice>
          <p>
            Estimativas <strong>não são classificações oficiais</strong>. Periódicos sem indicador nas listas importadas aparecem como “sem classificação verificada”. <Link href="/oportunidades/classificacao">Veja as regras e as listas importadas</Link>.
          </p>
        </Notice>
        <form className="filters" method="get" style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem 1rem", alignItems: "flex-end", marginBottom: "1rem" }}>
          <div className="field" style={{ margin: 0, minWidth: 220 }}>
            <label htmlFor="pq">Periódico, ISSN ou editora</label>
            <input id="pq" name="q" type="search" defaultValue={q} />
          </div>
          <fieldset style={{ margin: 0 }}>
            <legend>Classificação</legend>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0 0.9rem" }}>
              {Object.entries(LEVELS).map(([k, v]) => (
                <label key={k} className="check">
                  <input type="checkbox" name="nivel" value={k} defaultChecked={nivel.includes(k)} /> {k === "NC" ? "Sem classificação" : `${k} (${v.points})`}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="pbase">Presente em</label>
            <select id="pbase" name="base" defaultValue={base}>
              <option value="">Qualquer base</option>
              {Object.keys(INDEX_LABEL).map((b) => (
                <option key={b} value={b}>
                  {INDEX_LABEL[b]}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="pescopo">Origem</label>
            <select id="pescopo" name="escopo" defaultValue={escopo}>
              <option value="">Todas</option>
              <option value="nacional">Brasil</option>
              <option value="internacional">Exterior</option>
            </select>
          </div>
          <div className="btn-row">
            <button className="btn btn-small" type="submit">
              Filtrar
            </button>
            <Link className="btn btn-quiet btn-small" href="/oportunidades/periodicos">
              Limpar
            </Link>
          </div>
        </form>
        <p role="status" className="small">
          {rows.length} periódico(s)
        </p>
        {rows.length === 0 ? (
          <Empty>Nenhum periódico encontrado.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Periódico</th>
                  <th scope="col">ISSN / e-ISSN</th>
                  <th scope="col">Editora e país</th>
                  <th scope="col">Estimativa</th>
                  <th scope="col">Indicador decisivo</th>
                  <th scope="col">Bases</th>
                  <th scope="col">Chamadas abertas</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ journal: j, classification: c, bases, openCalls }) => {
                  const d = c?.decisive as ClassificationEvidence | null | undefined;
                  return (
                    <tr key={j.id}>
                      <td>
                        <Link href={`/oportunidades/periodicos/${j.id}`}>{j.title}</Link>
                        {j.acronym && j.acronym !== j.title ? <span className="muted small"> ({j.acronym})</span> : null}
                      </td>
                      <td className="nowrap">
                        {j.issn ?? "—"}
                        <br />
                        {j.eissn ?? "—"}
                      </td>
                      <td>
                        {j.publisher ?? <span className="muted">Não informado</span>}
                        <br />
                        <span className="small muted">{j.country ?? "País não informado"}</span>
                      </td>
                      <td>
                        <LevelTag level={c?.level} />
                        {c?.points ? <span className="small"> {c.points} pts</span> : null}
                      </td>
                      <td className="small">
                        {d ? (
                          <>
                            {INDICATOR_BASES[d.base]?.name ?? d.base}: <strong>{d.value}</strong>
                            {d.referenceYear ? ` (${d.referenceYear})` : ""}
                          </>
                        ) : (
                          <span className="muted">Não localizado</span>
                        )}
                      </td>
                      <td className="small">{bases.length ? bases.map((b) => INDEX_LABEL[b] ?? b).join(", ") : "—"}</td>
                      <td>{openCalls ? <Link href={`/oportunidades/chamadas?periodico=${j.id}`}>{openCalls}</Link> : "0"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
