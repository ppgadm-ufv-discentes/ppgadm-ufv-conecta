import Link from "next/link";
import { DateText, DemoTag, Empty, PageHeader } from "@/components/ui";
import { CONGRESS_STATUS } from "@/lib/congress-labels";
import { daysUntil, describeDaysLeft, todayIso } from "@/lib/dates";
import { listCongresses } from "@/lib/queries";

export const metadata = {
  title: "Congressos e eventos científicos",
  description: "Congressos nacionais e internacionais monitorados (EnANPAD, EnAPG, SemeAd, CONSAD, CLAD, AOM, IRSPM, IPA, EGOS e outros), com prazos confirmados no site oficial.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CongressesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const escopo = typeof sp.escopo === "string" ? sp.escopo : "";
  const all = await listCongresses();
  const rows = escopo ? all.filter((c) => c.scope === escopo) : all;
  const today = todayIso();
  const nextDeadline = (c: (typeof rows)[number]) => {
    if (c.status !== "confirmado") return null;
    const cands = [
      ["Submissão", c.submissionDeadline],
      ["Inscrição", c.registrationDeadline],
      ["Início", c.startDate],
    ].filter((x): x is [string, string] => !!x[1] && x[1] >= today);
    cands.sort((a, b) => a[1].localeCompare(b[1]));
    return cands[0] ?? null;
  };

  return (
    <>
      <PageHeader
        title="Congressos e eventos científicos"
        lead="Eventos acompanhados pelo monitoramento automático. Somente datas conferidas no site oficial são publicadas e enviadas ao calendário."
      />
      <div className="container">
        <form method="get" className="result-bar" aria-label="Filtrar congressos">
          <p style={{ margin: 0 }} role="status">
            <strong>{rows.length}</strong> evento(s)
          </p>
          <div>
            <label htmlFor="escopo" className="small">
              Abrangência
            </label>{" "}
            <select id="escopo" name="escopo" defaultValue={escopo}>
              <option value="">Todos</option>
              <option value="nacional">Nacionais</option>
              <option value="internacional">Internacionais</option>
            </select>{" "}
            <button className="btn btn-quiet btn-small" type="submit">
              Filtrar
            </button>
          </div>
        </form>
        {rows.length === 0 ? (
          <Empty>Nenhum evento cadastrado.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Evento</th>
                  <th scope="col">Organização</th>
                  <th scope="col">Abrangência</th>
                  <th scope="col">Próxima data confirmada</th>
                  <th scope="col">Situação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const st = CONGRESS_STATUS[c.status] ?? CONGRESS_STATUS.aguardando_divulgacao;
                  const nd = nextDeadline(c);
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/congressos/${c.slug}`}>
                          <strong>{c.acronym ?? c.name}</strong>
                          {c.edition ? ` ${c.edition}` : ""}
                        </Link>
                        {c.acronym ? (
                          <>
                            <br />
                            <span className="small muted">{c.name}</span>
                          </>
                        ) : null}
                        {c.isDemo && (
                          <>
                            {" "}
                            <DemoTag />
                          </>
                        )}
                      </td>
                      <td className="small">{c.organizer ?? <span className="muted">Não informado</span>}</td>
                      <td className="small">{c.scope === "internacional" ? "Internacional" : c.scope === "nacional" ? "Nacional" : "—"}</td>
                      <td className="small">
                        {nd ? (
                          <>
                            {nd[0]}: <DateText iso={nd[1]} />
                            <br />
                            <span className="muted">{describeDaysLeft(daysUntil(nd[1]))}</span>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <span className={`tag ${st.cls}`}>{st.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <section className="section" style={{ marginTop: "2rem" }}>
          <h2>Como as datas são obtidas</h2>
          <p>
            O monitoramento consulta o site oficial de cada evento três vezes ao dia. Quando encontra datas novas, a equipe confere o trecho de origem antes de publicá-las. Eventos sem datas
            divulgadas aparecem como “aguardando divulgação”. <Link href="/sobre#monitoramento">Saiba mais</Link>.
          </p>
          <p>
            Conhece um evento que deveria estar aqui? <Link href="/sugerir?tipo=congresso">Sugira o evento</Link>.
          </p>
        </section>
      </div>
    </>
  );
}
