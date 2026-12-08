import Link from "next/link";
import { OpportunityList } from "@/components/OpportunityList";
import { Empty, Notice, PageHeader, SectionHead } from "@/components/ui";
import { INTERNATIONAL_KINDS, OPPORTUNITY_KINDS } from "@/lib/catalog";
import { listOpportunities } from "@/lib/queries";

export const metadata = {
  title: "Editais e bolsas",
  description: "Editais de bolsas, financiamento de pesquisa, auxílio para eventos e outras oportunidades, sempre com link oficial e prazo.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function EditaisPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tipo = typeof sp.tipo === "string" && OPPORTUNITY_KINDS[sp.tipo] ? sp.tipo : "";
  const all = await listOpportunities({ international: false, includeClosed: true });
  const filt = tipo ? all.filter((o) => o.kind === tipo) : all;
  const open = filt.filter((o) => o.status === "publicado");
  const closed = filt.filter((o) => o.status === "encerrado").slice(0, 30);
  const kinds = [...new Set(all.map((o) => o.kind))].filter((k) => !INTERNATIONAL_KINDS.has(k));

  return (
    <>
      <PageHeader title="Editais e bolsas" lead="Oportunidades de bolsas, financiamento e apoio à pesquisa. Cada item traz o link oficial e o prazo informado pelo órgão responsável." />
      <div className="container layout-2col">
        <div>
          <Notice>
            <p>
              Itens encontrados automaticamente (CAPES, CNPq, UFV e outras fontes) só são publicados depois de conferidos pela equipe. Confirme sempre as regras no edital oficial.
            </p>
          </Notice>
          {kinds.length > 1 && (
            <nav aria-label="Tipos de oportunidade" className="section">
              <ul className="subtabs">
                <li>
                  <Link href="/editais" aria-current={!tipo ? "page" : undefined}>
                    Todos
                  </Link>
                </li>
                {kinds.map((k) => (
                  <li key={k}>
                    <Link href={`/editais?tipo=${k}`} aria-current={tipo === k ? "page" : undefined}>
                      {OPPORTUNITY_KINDS[k] ?? k}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <section className="section" aria-labelledby="abertos">
            <SectionHead title="Oportunidades abertas" id="abertos" />
            {open.length ? <OpportunityList rows={open} anchorPrefix="edital" basePath="/editais" /> : <Empty>Nenhum edital publicado no momento.</Empty>}
          </section>
          {closed.length > 0 && (
            <section className="section" aria-labelledby="encerrados">
              <SectionHead title="Encerrados recentemente" id="encerrados" />
              <OpportunityList rows={closed} anchorPrefix="edital" basePath="/editais" closed />
            </section>
          )}
        </div>
        <aside>
          <section className="section">
            <SectionHead title="Fontes acompanhadas" />
            <ul className="small" style={{ paddingLeft: "1.1rem" }}>
              <li>CAPES — editais e resultados</li>
              <li>CNPq — chamadas públicas</li>
              <li>Pró-Reitoria de Pesquisa e Pós-Graduação e Diretoria de Relações Internacionais da UFV</li>
            </ul>
            <p className="small">
              <Link href="/sobre#monitoramento">Como funciona o monitoramento</Link>
            </p>
          </section>
          <section className="section">
            <SectionHead title="Veja também" />
            <ul style={{ paddingLeft: "1.1rem" }}>
              <li>
                <Link href="/internacionalizacao">Internacionalização</Link>
              </li>
              <li>
                <Link href="/calendario?cat=editais">Prazos no calendário</Link>
              </li>
            </ul>
          </section>
          <section className="section">
            <SectionHead title="Conhece um edital?" />
            <Link className="btn btn-secondary btn-small" href="/sugerir?tipo=edital">
              Sugerir edital
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
