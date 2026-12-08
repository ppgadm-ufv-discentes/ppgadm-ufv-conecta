import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentList } from "@/components/DocumentList";
import { EventList } from "@/components/EventList";
import { DemoTag, Empty, PageHeader, SectionHead } from "@/components/ui";
import { getCommission, listDocuments, upcomingEvents } from "@/lib/queries";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const c = await getCommission((await params).slug);
  return c ? { title: c.name, description: c.description ?? undefined } : { title: "Comissão não encontrada" };
}

export default async function CommissionPage({ params }: { params: Params }) {
  const c = await getCommission((await params).slug);
  if (!c) notFound();
  const [next, past, docs] = await Promise.all([
    upcomingEvents({ commissionId: c.id, limit: 30 }),
    upcomingEvents({ commissionId: c.id, includePast: true, limit: 60 }),
    listDocuments({ commissionId: c.id }),
  ]);
  const now = Date.now();
  const done = past.filter((e) => (e.endsAt ?? e.startsAt).getTime() < now).slice(0, 20);

  return (
    <>
      <PageHeader title={c.name} crumbs={[{ href: "/representacao", label: "Representação discente" }, { label: c.name }]} lead={c.description ?? undefined}>
        {c.isDemo && (
          <p>
            <DemoTag />
          </p>
        )}
      </PageHeader>
      <div className="container layout-2col">
        <div>
          {c.activities && (
            <section className="section">
              <SectionHead title="Atividades" />
              <div className="prose">
                {c.activities.split(/\n{2,}/).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          )}
          <section className="section" aria-labelledby="agenda">
            <SectionHead title="Agenda da comissão" id="agenda" />
            {next.length ? <EventList rows={next} /> : <Empty>Nenhuma atividade programada.</Empty>}
          </section>
          {done.length > 0 && (
            <section className="section" aria-labelledby="realizadas">
              <SectionHead title="Atividades realizadas" id="realizadas" />
              <EventList rows={done} />
            </section>
          )}
          <section className="section" aria-labelledby="docs">
            <SectionHead title="Documentos" id="docs" />
            {docs.length ? <DocumentList rows={docs} /> : <Empty>Nenhum documento publicado.</Empty>}
          </section>
        </div>
        <aside>
          <section className="section">
            <SectionHead title="Composição" />
            {c.members.length ? (
              <ul className="item-list">
                {c.members.map((m, i) => (
                  <li key={i}>
                    <strong>{m.name}</strong>
                    {m.role ? <span className="small muted"> — {m.role}</span> : null}
                    {m.contact ? (
                      <>
                        <br />
                        <span className="small">{m.contact}</span>
                      </>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Composição não informada.</p>
            )}
          </section>
          <section className="section">
            <Link className="btn btn-secondary btn-small" href="/sugerir">
              Enviar sugestão à comissão
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
