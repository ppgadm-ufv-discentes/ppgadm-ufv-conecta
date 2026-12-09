import Link from "next/link";
import type { ClassificationEvidence } from "@/db/schema";
import { Empty, LevelTag, Notice, PageHeader, Pagination } from "@/components/ui";
import { INDICATOR_BASES, LEVELS } from "@/lib/catalog";
import { INDEX_LABEL, listJournals } from "@/lib/queries";

export const metadata = { title: "Periódicos e classificação estimada", description: "Periódicos da área com classificação estimada pela regra da Área 27 da CAPES (2025–2028) e evidências." };

const PER_PAGE = 50;
const PADM_URL = "https://periodicos-adm.com/";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function JournalsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const nivel = (Array.isArray(sp.nivel) ? sp.nivel : sp.nivel ? [sp.nivel] : []).filter((n) => LEVELS[n]);
  const q = typeof sp.q === "string" ? sp.q : "";
  const base = typeof sp.base === "string" ? sp.base : "";
  const escopo = typeof sp.escopo === "string" ? sp.escopo : "";
  const { ruleset, rows } = await listJournals({ q, nivel, base: base || undefined, escopo: escopo || undefined });
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(typeof sp.pagina === "string" ? sp.pagina : 1) || 1));
  const shown = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const qs = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k === "pagina") continue;
      for (const x of Array.isArray(v) ? v : v ? [v] : []) u.append(k, x);
    }
    if (p > 1) u.set("pagina", String(p));
    const str = u.toString();
    return `/oportunidades/periodicos${str ? `?${str}` : ""}`;
  };
  const padmSearch = q.trim() ? `${PADM_URL}?search_term=${encodeURIComponent(q.trim())}` : PADM_URL;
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
          <p>
            O catálogo reúne os periódicos das listas ABDC, ABS e SPELL e os do SJR em negócios, gestão e contabilidade ou administração pública. Os valores de ABDC, ABS, JCR e SPELL vêm da compilação do <a href={PADM_URL}>Periódicos-ADM</a>; o SJR vem do SCImago.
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
          {rows.length} periódico(s){pages > 1 ? ` — página ${page} de ${pages}` : ""}
        </p>
        {rows.length === 0 ? (
          <Empty>
            Nenhum periódico encontrado. O catálogo do portal cobre a área de Administração; para outras áreas, consulte o <a href={padmSearch}>Periódicos-ADM</a>.
          </Empty>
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
                {shown.map(({ journal: j, classification: c, bases, openCalls }) => {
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
        <Pagination page={page} pages={pages} makeHref={qs} />
        {rows.length > 0 && q.trim() ? (
          <p className="small muted">
            Não achou o periódico que procurava? Consulte também o <a href={padmSearch}>Periódicos-ADM</a>.
          </p>
        ) : null}
      </div>
    </>
  );
}
