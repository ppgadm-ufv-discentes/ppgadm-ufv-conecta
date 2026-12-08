import Link from "next/link";
import { EventList } from "@/components/EventList";
import { OpportunityList } from "@/components/OpportunityList";
import { Empty, Notice, PageHeader, SectionHead } from "@/components/ui";
import { OPPORTUNITY_KINDS } from "@/lib/catalog";
import { listOpportunities, upcomingEvents } from "@/lib/queries";

export const metadata = {
  title: "Internacionalização",
  description: "Mobilidade acadêmica, doutorado sanduíche, intercâmbio, estágios de pesquisa no exterior, cursos internacionais e chamadas de cooperação científica.",
};

export default async function InternationalPage() {
  const [all, intlEvents] = await Promise.all([listOpportunities({ international: true, includeClosed: true }), upcomingEvents({ categories: ["internacionalizacao"], limit: 10 })]);
  const open = all.filter((o) => o.status === "publicado");
  const closed = all.filter((o) => o.status === "encerrado").slice(0, 20);
  const groups = Object.keys(OPPORTUNITY_KINDS)
    .map((k) => ({ kind: k, rows: open.filter((o) => o.kind === k) }))
    .filter((g) => g.rows.length);

  return (
    <>
      <PageHeader
        title="Internacionalização"
        lead="Oportunidades de mobilidade, doutorado sanduíche, intercâmbio, estágios de pesquisa, cursos e cooperação científica internacional, sempre com link oficial e prazo."
      />
      <div className="container layout-2col">
        <div>
          <Notice>
            <p>Os itens são conferidos pela equipe antes da publicação. Requisitos, valores e prazos devem ser confirmados na chamada oficial.</p>
          </Notice>
          {groups.length === 0 ? (
            <Empty>Nenhuma oportunidade internacional publicada no momento.</Empty>
          ) : (
            groups.map((g) => (
              <section className="section" key={g.kind} aria-labelledby={`k-${g.kind}`}>
                <SectionHead title={OPPORTUNITY_KINDS[g.kind]} id={`k-${g.kind}`} />
                <OpportunityList rows={g.rows} anchorPrefix="oportunidade" basePath="/internacionalizacao" />
              </section>
            ))
          )}
          <section className="section" aria-labelledby="eventos-intl">
            <SectionHead title="Atividades de internacionalização" id="eventos-intl" more={{ href: "/calendario?cat=internacionalizacao", label: "No calendário" }} />
            {intlEvents.length ? <EventList rows={intlEvents} /> : <Empty>Nenhuma atividade programada.</Empty>}
          </section>
          {closed.length > 0 && (
            <section className="section" aria-labelledby="encerradas">
              <SectionHead title="Encerradas recentemente" id="encerradas" />
              <OpportunityList rows={closed} anchorPrefix="oportunidade" basePath="/internacionalizacao" closed />
            </section>
          )}
        </div>
        <aside>
          <section className="section">
            <SectionHead title="Fontes oficiais" />
            <ul className="small" style={{ paddingLeft: "1.1rem" }}>
              <li>
                <a href="https://dri.ufv.br/" rel="noopener noreferrer" target="_blank">
                  Diretoria de Relações Internacionais da UFV<span className="visually-hidden"> (abre em nova aba)</span>
                </a>
              </li>
              <li>
                <a href="https://www.gov.br/capes/pt-br/assuntos/editais-e-resultados-capes" rel="noopener noreferrer" target="_blank">
                  CAPES — editais e resultados<span className="visually-hidden"> (abre em nova aba)</span>
                </a>
              </li>
              <li>
                <a href="https://www.gov.br/cnpq/pt-br/chamadas/abertas-para-submissao" rel="noopener noreferrer" target="_blank">
                  CNPq — chamadas abertas<span className="visually-hidden"> (abre em nova aba)</span>
                </a>
              </li>
            </ul>
          </section>
          <section className="section">
            <SectionHead title="Publicar no exterior" />
            <ul style={{ paddingLeft: "1.1rem" }}>
              <li>
                <Link href="/oportunidades/chamadas?escopo=internacional">Chamadas de periódicos internacionais</Link>
              </li>
              <li>
                <Link href="/congressos?escopo=internacional">Congressos internacionais</Link>
              </li>
            </ul>
          </section>
          <section className="section">
            <Link className="btn btn-secondary btn-small" href="/sugerir?tipo=oportunidade">
              Sugerir oportunidade
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
