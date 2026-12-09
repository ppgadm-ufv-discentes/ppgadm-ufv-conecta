import Link from "next/link";
import { CallList } from "@/components/CallList";
import { Empty, Notice, PageHeader, SectionHead } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { activeSourceCount, lastMonitorRun, radarCounts, searchCalls } from "@/lib/queries";

export const metadata = {
  title: "Radar científico — oportunidades de publicação",
  description: "Chamadas abertas de periódicos nacionais e internacionais em Administração e áreas afins, com classificação estimada (Área 27 CAPES, 2025–2028).",
};

export default async function RadarPage() {
  const [calls, continuous, counts, run, nSources] = await Promise.all([
    searchCalls({ ordem: "prazo" }),
    searchCalls({ fluxo: "somente", ordem: "classificacao" }),
    radarCounts(),
    lastMonitorRun(),
    activeSourceCount(),
  ]);
  const top = calls.filter((c) => c.classification?.level === "MB" || c.classification?.level === "B");
  const others = calls.filter((c) => !(c.classification?.level === "MB" || c.classification?.level === "B"));

  return (
    <>
      <PageHeader
        title="Radar científico"
        lead="Chamadas abertas para submissão de artigos, dossiês e edições especiais, coletadas automaticamente em sites oficiais e confirmadas com evidência de origem e prazo."
      >
        <p className="stat-line">
          <span>
            <strong>{counts.confirmed}</strong> chamada(s) com prazo confirmado
          </span>
          <span>
            <strong>{counts.continuous}</strong> em fluxo contínuo
          </span>
          <span>
            <strong>{counts.review}</strong> em verificação pela equipe
          </span>
          <span>
            <strong>{nSources}</strong> fontes ativas
          </span>
          <span>Última verificação: {run ? formatDateTime(run.finishedAt ?? run.startedAt) : "ainda não executada"}</span>
        </p>
      </PageHeader>
      <div className="container layout-2col">
        <div>
          <Notice>
            <p>
              A classificação MB/B/R/F é uma <strong>estimativa</strong> calculada com as regras do Documento de Área 27 da CAPES (quadriênio 2025–2028) e as listas importadas (ABDC, ABS/AJG, JCR, SJR, SPELL e SciELO; parte delas pela compilação do Periódicos-ADM). Não substitui a avaliação oficial. Confira sempre o prazo no link oficial da chamada.
            </p>
          </Notice>

          <section className="section" aria-labelledby="mb-b">
            <SectionHead title="Chamadas em periódicos MB e B" id="mb-b" more={{ href: "/oportunidades/chamadas?nivel=MB&nivel=B", label: "Filtrar" }} />
            {top.length ? (
              <CallList rows={top} />
            ) : (
              <Empty>
                Nenhuma chamada confirmada em periódicos com estrato MB ou B estimado. Isso também ocorre quando as listas de indicadores ainda não foram importadas — veja{" "}
                <Link href="/oportunidades/classificacao">como a classificação é calculada</Link>.
              </Empty>
            )}
          </section>

          <section className="section" aria-labelledby="demais">
            <SectionHead title="Demais chamadas abertas" id="demais" more={{ href: "/oportunidades/chamadas", label: "Todas, com filtros" }} />
            {others.length ? <CallList rows={others.slice(0, 15)} /> : <Empty>Nenhuma outra chamada confirmada no momento.</Empty>}
          </section>

          <section className="section" aria-labelledby="fluxo">
            <SectionHead title="Fluxo contínuo" id="fluxo" more={{ href: "/oportunidades/chamadas?fluxo=somente", label: "Ver todas" }} />
            <p className="small muted">Periódicos que recebem submissões permanentemente, sem prazo final. Listados separadamente das chamadas com prazo.</p>
            {continuous.length ? <CallList rows={continuous.slice(0, 10)} /> : <Empty>Nenhum periódico em fluxo contínuo confirmado.</Empty>}
          </section>
        </div>
        <aside>
          <section className="section">
            <SectionHead title="Consultar" />
            <ul style={{ paddingLeft: "1.1rem" }}>
              <li>
                <Link href="/oportunidades/chamadas">Chamadas com filtros e ordenação</Link>
              </li>
              <li>
                <Link href="/oportunidades/chamadas?status=todas">Incluir chamadas em verificação</Link>
              </li>
              <li>
                <Link href="/oportunidades/chamadas?status=encerradas">Chamadas encerradas (histórico)</Link>
              </li>
              <li>
                <Link href="/oportunidades/periodicos">Periódicos e classificação estimada</Link>
              </li>
              <li>
                <Link href="/oportunidades/classificacao">Regras e fontes da classificação</Link>
              </li>
              <li>
                <Link href="/sobre#monitoramento">Como funciona o monitoramento</Link>
              </li>
            </ul>
          </section>
          <section className="section">
            <SectionHead title="Conhece uma chamada?" />
            <p className="small">Envie o link oficial. A equipe confere a fonte e o prazo antes de publicar.</p>
            <Link className="btn btn-secondary btn-small" href="/sugerir?tipo=chamada">
              Sugerir chamada
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}
