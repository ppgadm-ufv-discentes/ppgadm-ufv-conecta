import Link from "next/link";
import { EventList } from "@/components/EventList";
import { DemoTag, Empty, Ext, Notice, PageHeader, V } from "@/components/ui";
import { listLabs, upcomingEvents } from "@/lib/queries";

export const metadata = {
  title: "Laboratórios",
  description: "LabQuali, LabQuanti e LabLin: funcionamento, horários, software disponível, agendamento, materiais e atividades.",
};

const STATUS: Record<string, { label: string; cls: string }> = {
  planejamento: { label: "Em planejamento", cls: "tag-review" },
  ativo: { label: "Em funcionamento", cls: "tag-ok" },
  suspenso: { label: "Suspenso", cls: "tag-closed" },
};

export default async function LabsPage() {
  const labs = await listLabs();
  const eventsByLab = await Promise.all(labs.map((l) => upcomingEvents({ labId: l.id, limit: 5 })));
  return (
    <>
      <PageHeader title="Laboratórios" lead="Laboratórios de apoio à pesquisa e à formação metodológica dos discentes do PPGADM." />
      <div className="container prose-wide">
        <nav aria-label="Laboratórios nesta página" className="section">
          <ul className="subtabs">
            {labs.map((l) => (
              <li key={l.id}>
                <a href={`#${l.slug}`}>{l.acronym ?? l.name}</a>
              </li>
            ))}
          </ul>
        </nav>
        {labs.length === 0 && <Empty>Nenhum laboratório cadastrado.</Empty>}
        {labs.map((l, i) => {
          const st = STATUS[l.status] ?? STATUS.planejamento;
          return (
            <section key={l.id} id={l.slug} className="section anchor-target" aria-labelledby={`h-${l.slug}`}>
              <h2 id={`h-${l.slug}`}>
                {l.acronym ? `${l.acronym} — ${l.name}` : l.name} <span className={`tag ${st.cls}`}>{st.label}</span> {l.isDemo && <DemoTag />}
              </h2>
              {l.statusNote && (
                <Notice kind={l.status === "planejamento" ? "warn" : "info"}>
                  <p>{l.statusNote}</p>
                </Notice>
              )}
              {l.description && <p>{l.description}</p>}
              <dl className="dl-grid">
                <dt>Responsável</dt>
                <dd>
                  <V value={l.responsible} />
                </dd>
                <dt>Horário de funcionamento</dt>
                <dd>
                  <V value={l.openingHours} fallback={l.status === "planejamento" ? "A definir" : "Não informado"} />
                </dd>
                <dt>Software disponível</dt>
                <dd>
                  <V value={l.software.join(", ")} />
                </dd>
                <dt>Agendamento</dt>
                <dd>
                  {l.schedulingInfo ?? (l.schedulingUrl ? null : <span className="muted">{l.status === "planejamento" ? "A definir" : "Não informado"}</span>)}
                  {l.schedulingUrl && (
                    <>
                      {l.schedulingInfo ? " " : ""}
                      <Ext href={l.schedulingUrl}>Agendar uso</Ext>
                    </>
                  )}
                </dd>
                <dt>Atividades</dt>
                <dd>
                  <V value={l.activities} />
                </dd>
                <dt>Projetos</dt>
                <dd>
                  <V value={l.projects} />
                </dd>
                <dt>Materiais</dt>
                <dd>
                  {l.materials.length ? (
                    <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
                      {l.materials.map((m, k) => (
                        <li key={k}>
                          <Ext href={m.url}>{m.label}</Ext>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="muted">Nenhum material publicado</span>
                  )}
                </dd>
              </dl>
              <h3>Próximas atividades</h3>
              {eventsByLab[i].length ? <EventList rows={eventsByLab[i]} showType /> : <p className="muted small">Nenhuma atividade programada.</p>}
            </section>
          );
        })}
        <p className="small">
          Atividades dos laboratórios também aparecem no <Link href="/calendario?cat=laboratorios">calendário</Link>.
        </p>
      </div>
    </>
  );
}
