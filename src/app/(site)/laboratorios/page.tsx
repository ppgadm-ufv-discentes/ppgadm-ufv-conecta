import Link from "next/link";
import { EventList } from "@/components/EventList";
import { DemoTag, Empty, Ext, Notice, PageHeader, V } from "@/components/ui";
import { IPPDS_EMAIL, IPPDS_LINKS, ippdsLabUrl } from "@/lib/ippds";
import { listLabs, upcomingEvents } from "@/lib/queries";

export const metadata = {
  title: "Laboratórios",
  description: "LabQuali, LabQuanti e LabLin: situação, recursos, atividades e acesso ao agendamento no portal do IPPDS.",
};

const STATUS: Record<string, { label: string; cls: string }> = {
  planejamento: { label: "Em reativação", cls: "tag-review" },
  ativo: { label: "Em funcionamento", cls: "tag-ok" },
  suspenso: { label: "Suspenso", cls: "tag-closed" },
};

export default async function LabsPage() {
  const labs = await listLabs();
  const eventsByLab = await Promise.all(labs.map((l) => upcomingEvents({ labId: l.id, limit: 5 })));
  return (
    <>
      <PageHeader title="Laboratórios" lead="Os laboratórios do IPPDS apoiam a pesquisa e a formação na UFV. Consulte os recursos disponíveis e solicite um horário no portal do Instituto.">
        <div className="btn-row" style={{ marginTop: "0.9rem" }}>
          <Ext className="btn" href={IPPDS_LINKS.agendar}>
            Consultar horários e solicitar reserva
          </Ext>
          <Ext className="btn btn-secondary" href={IPPDS_LINKS.usuario}>
            Acompanhar solicitações
          </Ext>
        </div>
        <p className="small muted" style={{ margin: "0.6rem 0 0" }}>
          Os botões abrem o portal do IPPDS em nova aba. É preciso entrar com a conta @ufv.br.
        </p>
      </PageHeader>
      <div className="container prose-wide">
        <nav aria-label="Laboratórios nesta página" className="section">
          <ul className="subtabs">
            {labs.map((l) => (
              <li key={l.id}>
                <a href={`#${l.slug}`}>{l.acronym ?? l.name}</a>
              </li>
            ))}
            <li>
              <a href="#como-agendar">Como agendar</a>
            </li>
          </ul>
        </nav>
        <Notice>
          <p>A liberação de salas, estações e serviços é gradual. Confira a disponibilidade no portal do IPPDS.</p>
        </Notice>
        {labs.length === 0 && <Empty>Nenhum laboratório cadastrado.</Empty>}
        {labs.map((l, i) => {
          const st = STATUS[l.status] ?? STATUS.planejamento;
          const short = l.acronym ?? l.name;
          const about = ippdsLabUrl(l.slug);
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
              {l.description && <p style={{ whiteSpace: "pre-line" }}>{l.description}</p>}
              {/* A reserva só aparece quando há link cadastrado no painel; nunca é liberada pela data. */}
              {(about || l.schedulingUrl) && (
                <p className="btn-row">
                  {l.schedulingUrl && (
                    <Ext className="btn" href={l.schedulingUrl}>
                      Solicitar reserva no {short}
                    </Ext>
                  )}
                  {about && (
                    <Ext className="btn btn-secondary" href={about}>
                      Conhecer o {short}
                    </Ext>
                  )}
                </p>
              )}
              <dl className="dl-grid">
                <dt>Responsável</dt>
                <dd>
                  <V value={l.responsible} />
                </dd>
                <dt>Horário de funcionamento</dt>
                <dd>
                  <V value={l.openingHours} fallback={l.schedulingUrl ? "Não informado; consulte o calendário no portal do IPPDS" : "Não informado"} />
                </dd>
                <dt>Software disponível</dt>
                <dd>
                  <V value={l.software.join(", ")} />
                </dd>
                {l.schedulingInfo && (
                  <>
                    <dt>Orientações</dt>
                    <dd>{l.schedulingInfo}</dd>
                  </>
                )}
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
              <h3>Programação confirmada</h3>
              {eventsByLab[i].length ? <EventList rows={eventsByLab[i]} showType /> : <p className="muted small">Nenhuma atividade confirmada até o momento.</p>}
              {(l.activities || l.projects) && (
                <>
                  <h3>Propostas em discussão</h3>
                  <p className="muted small">Ideias de cursos, atividades e projetos ainda não confirmadas. Podem mudar ou não acontecer.</p>
                  <dl className="dl-grid">
                    {l.activities && (
                      <>
                        <dt>Atividades e cursos</dt>
                        <dd>{l.activities}</dd>
                      </>
                    )}
                    {l.projects && (
                      <>
                        <dt>Projetos</dt>
                        <dd>{l.projects}</dd>
                      </>
                    )}
                  </dl>
                </>
              )}
            </section>
          );
        })}
        <section id="como-agendar" className="section anchor-target" aria-labelledby="h-como-agendar">
          <h2 id="h-como-agendar">Como agendar</h2>
          <ol>
            <li>Escolha o laboratório e selecione uma sala, estação de trabalho ou serviço.</li>
            <li>Confira o calendário e escolha uma data e um horário livres.</li>
            <li>Preencha o formulário e aceite o termo de responsabilidade.</li>
            <li>Acompanhe o pedido na Área do usuário. A reserva só está garantida após a confirmação por e-mail.</li>
          </ol>
          <h3>Apoio no portal do IPPDS</h3>
          <ul>
            <li>
              <Ext href={IPPDS_LINKS.inicio}>Portal do IPPDS</Ext>
            </li>
            <li>
              <Ext href={IPPDS_LINKS.documentos}>Documentos</Ext>
            </li>
            <li>
              <Ext href={IPPDS_LINKS.faq}>Perguntas frequentes</Ext>
            </li>
            <li>
              <Ext href={IPPDS_LINKS.cursos}>Cursos e capacitações</Ext>
            </li>
          </ul>
          <p>
            Dúvidas sobre os laboratórios: <a href={`mailto:${IPPDS_EMAIL}`}>{IPPDS_EMAIL}</a>.
          </p>
        </section>
        <p className="small">
          Atividades dos laboratórios também aparecem no <Link href="/calendario?cat=laboratorios">calendário</Link>.
        </p>
      </div>
    </>
  );
}
