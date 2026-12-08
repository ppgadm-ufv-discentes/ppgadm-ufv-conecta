import Link from "next/link";
import { notFound } from "next/navigation";
import { ClassificationBlock } from "@/components/ClassificationBlock";
import { CallStatusTag, Ext, PageHeader, V } from "@/components/ui";
import { APC_STATUS, INDICATOR_BASES, LANGUAGE_NAMES } from "@/lib/catalog";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { getJournalDetail } from "@/lib/queries";

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const d = await getJournalDetail(Number((await params).id));
  return d ? { title: d.journal.title } : { title: "Periódico não encontrado" };
}

export default async function JournalPage({ params }: { params: Params }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const d = await getJournalDetail(id);
  if (!d) notFound();
  const { journal: j, classification, ruleset, indicators, calls } = d;
  const prov = j.provenance ?? {};
  const src = (field: string) =>
    prov[field] ? (
      <span className="small muted">
        {" "}
        — fonte: {prov[field].url ? <Ext href={prov[field].url}>{prov[field].source}</Ext> : prov[field].source}, {formatDateIso(prov[field].fetchedAt.slice(0, 10))}
      </span>
    ) : null;
  const legacy = indicators.filter((r) => r.i.base === "QUALIS");

  return (
    <>
      <PageHeader title={j.title} crumbs={[{ href: "/oportunidades", label: "Oportunidades científicas" }, { href: "/oportunidades/periodicos", label: "Periódicos" }, { label: j.acronym ?? j.title }]} />
      <div className="container">
        <section className="section">
          <h2>Dados do periódico</h2>
          <dl className="dl-grid">
            <dt>ISSN</dt>
            <dd>
              <V value={j.issn} />
            </dd>
            <dt>e-ISSN</dt>
            <dd>
              <V value={j.eissn} />
            </dd>
            <dt>Instituição editora</dt>
            <dd>
              <V value={j.publisher} />
              {src("publisher")}
            </dd>
            <dt>País</dt>
            <dd>
              <V value={j.country} />
              {src("country")}
            </dd>
            <dt>Página oficial</dt>
            <dd>
              <Ext href={j.homepageUrl} />
            </dd>
            <dt>Idiomas</dt>
            <dd>
              <V value={j.languages.map((l) => LANGUAGE_NAMES[l] ?? l).join(", ")} />
              {src("languages")}
            </dd>
            <dt>Taxas de publicação (APC)</dt>
            <dd>
              {APC_STATUS[j.apcStatus] ?? j.apcStatus}
              {j.apcDetails ? ` — ${j.apcDetails}` : ""}
              {src("apcStatus")}
            </dd>
            <dt>Indexação verificada</dt>
            <dd>
              {j.indexing.length ? (
                j.indexing.map((x, i) => (
                  <span key={i}>
                    {i > 0 && ", "}
                    {x.url ? <Ext href={x.url}>{x.base}</Ext> : x.base}
                    {x.verifiedAt ? <span className="small muted"> ({formatDateIso(x.verifiedAt)})</span> : null}
                  </span>
                ))
              ) : (
                <span className="muted">Não informado</span>
              )}
            </dd>
            <dt>Indicadores bibliométricos</dt>
            <dd>
              {Object.keys(j.metrics).length ? (
                <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                  {Object.entries(j.metrics).map(([k, m]) => (
                    <li key={k}>
                      {m.source}: <strong>{String(m.value)}</strong>
                      {m.year ? ` (${m.year})` : ""} {m.url && <Ext href={m.url}>fonte</Ext>}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="muted">Não informado</span>
              )}
            </dd>
            <dt>Última atualização dos metadados</dt>
            <dd>{j.lastEnrichedAt ? formatDateTime(j.lastEnrichedAt) : <span className="muted">Ainda não consultado</span>}</dd>
          </dl>
        </section>

        <ClassificationBlock
          classification={classification}
          ruleset={ruleset}
          legacy={legacy.map((r) => ({ value: r.i.value, category: r.i.category, referenceYear: r.i.referenceYear, sourceUrl: r.i.sourceUrl ?? INDICATOR_BASES.QUALIS.officialUrl, notes: r.imp?.notes }))}
        />

        <section className="section">
          <h2>Registros nas listas importadas</h2>
          {indicators.length === 0 ? (
            <p className="muted">Este periódico não foi localizado nas listas de indicadores importadas.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Base</th>
                    <th>Valor</th>
                    <th>Ano</th>
                    <th>Categoria/área</th>
                    <th>Vínculo</th>
                    <th>Lista</th>
                  </tr>
                </thead>
                <tbody>
                  {indicators.map(({ i, imp }) => (
                    <tr key={i.id}>
                      <td>{INDICATOR_BASES[i.base]?.name ?? i.base}</td>
                      <td>{i.value ?? "—"}</td>
                      <td>{i.referenceYear ?? "—"}</td>
                      <td>{i.category ?? "—"}</td>
                      <td className="small">{i.matchMethod === "issn" ? "por ISSN" : i.matchMethod === "titulo" ? "por título" : i.matchMethod ?? "—"}</td>
                      <td className="small">
                        {imp ? (
                          <>
                            {imp.fileName ?? "arquivo"} — importada em {formatDateTime(imp.importedAt, { time: false })}
                            {imp.status !== "ativo" ? " (substituída)" : ""}
                          </>
                        ) : (
                          "manual"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="section">
          <h2>Chamadas deste periódico</h2>
          {calls.length === 0 ? (
            <p className="muted">Nenhuma chamada registrada.</p>
          ) : (
            <ul className="item-list">
              {calls.map((c) => (
                <li key={c.id}>
                  <p className="item-title">
                    <Link href={`/oportunidades/chamadas/${c.slug}`}>{c.titleOriginal}</Link> <CallStatusTag status={c.status} />
                  </p>
                  <p className="item-meta">
                    <span>Prazo {c.deadline ? formatDateIso(c.deadline) : "não informado"}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
