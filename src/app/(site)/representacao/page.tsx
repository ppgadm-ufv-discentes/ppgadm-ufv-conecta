import Link from "next/link";
import { DocumentList } from "@/components/DocumentList";
import { EventList } from "@/components/EventList";
import { DemoTag, Empty, PageHeader, SectionHead } from "@/components/ui";
import { DOCUMENT_KINDS } from "@/lib/catalog";
import { listCommissions, listDocuments, listRepresentatives, upcomingEvents } from "@/lib/queries";

export const metadata = {
  title: "Representação discente",
  description: "Comissões, representantes discentes, reuniões, atas, relatórios, planejamento, projetos, formulários e consultas à comunidade do PPGADM/UFV.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function RepresentationPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const doc = typeof sp.doc === "string" && DOCUMENT_KINDS[sp.doc] ? sp.doc : "";
  const [commissions, reps, meetings, docs] = await Promise.all([listCommissions(), listRepresentatives(), upcomingEvents({ categories: ["reunioes"], limit: 10 }), listDocuments({ kind: doc || undefined })]);
  const bodies = [...new Set(reps.map((r) => r.body))];

  return (
    <>
      <PageHeader
        title="Representação discente"
        lead="Espaço da representação discente do PPGADM: comissões de trabalho, representantes nos colegiados, reuniões, documentos e consultas à comunidade."
      />
      <div className="container layout-2col">
        <div>
          <section className="section" aria-labelledby="comissoes">
            <SectionHead title="Comissões" id="comissoes" />
            {commissions.length ? (
              <ul className="item-list">
                {commissions.map((c) => (
                  <li key={c.id}>
                    <p className="item-title">
                      <Link href={`/representacao/${c.slug}`}>{c.name}</Link> {c.isDemo && <DemoTag />}
                    </p>
                    {c.description && <p style={{ margin: "0.25rem 0" }}>{c.description}</p>}
                    <p className="item-meta">
                      <span>{c.members.length} integrante(s)</span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nenhuma comissão cadastrada.</Empty>
            )}
          </section>

          <section className="section" aria-labelledby="representantes">
            <SectionHead title="Representantes discentes" id="representantes" />
            {reps.length === 0 ? (
              <Empty>Nenhum representante cadastrado.</Empty>
            ) : (
              bodies.map((b) => (
                <div key={b} style={{ marginBottom: "1.2rem" }}>
                  <h3 style={{ fontSize: "1.02rem" }}>{b}</h3>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Nome</th>
                          <th scope="col">Vaga</th>
                          <th scope="col">Nível</th>
                          <th scope="col">Mandato</th>
                          <th scope="col">Contato</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reps
                          .filter((r) => r.body === b)
                          .map((r) => (
                            <tr key={r.id}>
                              <td>
                                {r.name} {r.isDemo && <DemoTag />}
                                {r.note && <span className="small muted" style={{ display: "block" }}>{r.note}</span>}
                              </td>
                              <td>{r.seat === "titular" ? "Titular" : r.seat === "suplente" ? "Suplente" : "—"}</td>
                              <td>{r.level === "mestrado" ? "Mestrado" : r.level === "doutorado" ? "Doutorado" : "—"}</td>
                              <td>{r.term ?? "—"}</td>
                              <td>{r.contact ?? "—"}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="section anchor-target" id="reunioes" aria-labelledby="h-reunioes">
            <SectionHead title="Reuniões e assembleias" id="h-reunioes" more={{ href: "/calendario?cat=reunioes", label: "No calendário" }} />
            {meetings.length ? <EventList rows={meetings} /> : <Empty>Nenhuma reunião agendada.</Empty>}
          </section>

          <section className="section anchor-target" id="documentos" aria-labelledby="h-documentos">
            <SectionHead title="Atas, relatórios e documentos" id="h-documentos" />
            <ul className="subtabs" aria-label="Tipos de documento">
              <li>
                <Link href="/representacao#documentos" aria-current={!doc ? "page" : undefined}>
                  Todos
                </Link>
              </li>
              {Object.entries(DOCUMENT_KINDS).map(([k, v]) => (
                <li key={k}>
                  <Link href={`/representacao?doc=${k}#documentos`} aria-current={doc === k ? "page" : undefined}>
                    {v}
                  </Link>
                </li>
              ))}
            </ul>
            {docs.length ? <DocumentList rows={docs} /> : <Empty>Nenhum documento publicado{doc ? " deste tipo" : ""}.</Empty>}
          </section>
        </div>
        <aside>
          <section className="section">
            <SectionHead title="Participe" />
            <p className="small">Envie sugestões de atividades, demandas da turma ou temas para as próximas reuniões. A representação analisa cada envio.</p>
            <Link className="btn btn-secondary btn-small" href="/sugerir">
              Enviar sugestão
            </Link>
          </section>
          <section className="section">
            <SectionHead title="Acompanhe" />
            <ul style={{ paddingLeft: "1.1rem" }}>
              <li>
                <Link href="/boletim">Receber o boletim PPGADM em Agenda</Link>
              </li>
              <li>
                <Link href="/noticias">Comunicados da representação</Link>
              </li>
            </ul>
          </section>
          <section className="section">
            <p className="small muted">
              Este portal é uma iniciativa da representação discente e não é um canal oficial da UFV. Informações institucionais devem ser confirmadas com a secretaria do programa.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
