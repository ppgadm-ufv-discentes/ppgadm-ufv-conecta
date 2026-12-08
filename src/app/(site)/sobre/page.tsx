import Link from "next/link";
import { Ext, Notice, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { aiEnabled } from "@/lib/monitor/ai";
import { BOT_NAME, userAgent } from "@/lib/monitor/http";
import { searchConfigured } from "@/lib/monitor/runner";
import { getSchedule, nextSlots } from "@/lib/monitor/schedule";
import { getLines, listPublicSources, recentMonitorRuns } from "@/lib/queries";

export const metadata = {
  title: "Sobre o portal",
  description: "O que é o PPGADM UFV Conecta, quem mantém o portal, linhas de pesquisa do programa e como funciona o monitoramento automático de chamadas, congressos e editais.",
};

const KIND: Record<string, string> = { ojs: "OJS (feed/anúncios)", rss: "Feed RSS/Atom", html: "Página HTML", congress: "Site do evento", opportunity: "Página de editais", search: "API de busca" };
const TARGET: Record<string, string> = { calls: "Chamadas de periódicos", congresses: "Congressos", opportunities: "Editais e oportunidades" };
const RUN_STATUS: Record<string, string> = { executando: "Em execução", concluida: "Concluída", concluida_com_erros: "Concluída com falhas em algumas fontes", parcial: "Parcial (tempo esgotado)", falhou: "Falhou" };

export default async function AboutPage() {
  const [lines, sources, runs, schedule] = await Promise.all([getLines(), listPublicSources(), recentMonitorRuns(8), getSchedule()]);
  const hours = schedule.hours.map((h) => `${h}h`).join(", ").replace(/, ([^,]*)$/, " e $1");
  const next = schedule.enabled ? nextSlots(new Date(), schedule, 3) : [];
  const active = sources.filter((s) => s.active);
  const inactive = sources.filter((s) => !s.active);

  return (
    <>
      <PageHeader title="Sobre o portal" lead="O PPGADM UFV Conecta reúne, em um só lugar, a agenda acadêmica e as oportunidades científicas de interesse da comunidade do Programa de Pós-Graduação em Administração da UFV." />
      <div className="container prose-wide">
        <Notice kind="warn">
          <p>
            <strong>Iniciativa da representação discente.</strong> Este portal não é um canal oficial da Universidade Federal de Viçosa nem do PPGADM. Informações institucionais (prazos
            regimentais, editais internos, resultados) devem ser confirmadas na <Ext href="https://posadministracao.ufv.br/">página oficial do programa</Ext> ou com a secretaria.
          </p>
        </Notice>

        <section className="section" aria-labelledby="proposito">
          <h2 id="proposito">Propósito</h2>
          <p>
            Facilitar o acesso a defesas, qualificações, cursos, eventos, chamadas de periódicos, congressos, editais e atividades da representação discente, com informações verificadas e links
            para as fontes oficiais. O conteúdo é mantido por discentes e colaboradores com perfis de acesso definidos no painel administrativo.
          </p>
          <p>
            Sugestões de atividades e oportunidades podem ser enviadas por qualquer pessoa pelo <Link href="/sugerir">formulário de sugestões</Link>; nada é publicado sem conferência.
          </p>
        </section>

        <section className="section anchor-target" id="linhas" aria-labelledby="h-linhas">
          <h2 id="h-linhas">Linhas de pesquisa do PPGADM</h2>
          {lines.map((l) => (
            <div key={l.id} style={{ marginBottom: "1rem" }}>
              <h3 style={{ fontSize: "1.05rem", marginBottom: "0.25rem" }}>{l.name}</h3>
              {l.summary && <p style={{ margin: "0 0 0.25rem" }}>{l.summary}</p>}
              <p className="small muted" style={{ margin: 0 }}>
                {l.cycle ? `${l.cycle}. ` : ""}
                Fonte: <Ext href={l.officialUrl}>página oficial do programa</Ext>
              </p>
            </div>
          ))}
          <p className="small">As palavras-chave de cada linha são usadas para indicar a aderência temática das chamadas de periódicos.</p>
        </section>

        <section className="section anchor-target" id="monitoramento" aria-labelledby="h-monitoramento">
          <h2 id="h-monitoramento">Como funciona o monitoramento automático</h2>
          <p>
            Um robô no servidor do portal consulta as fontes cadastradas{" "}
            {schedule.enabled ? (
              <>
                diariamente às <strong>{hours}</strong> (horário de Brasília)
              </>
            ) : (
              <strong>(agendamento pausado pela equipe)</strong>
            )}
            . A execução é disparada por um agendador externo e não depende de alguém estar com o portal aberto.
            {next.length > 0 && <> Próximas execuções: {next.map((d) => formatDateTime(d)).join("; ")}.</>}
          </p>
          <h3>O que o robô faz</h3>
          <ul>
            <li>Lê feeds e páginas de anúncios de periódicos (inclusive revistas em OJS), páginas de editais da CAPES, do CNPq e da UFV e os sites oficiais dos congressos.</li>
            <li>Extrai título, prazo, tipo de chamada, idioma, taxas e link de submissão. Prazos só são registrados quando a data, com ano, aparece no texto da fonte.</li>
            <li>Elimina duplicidades, detecta prorrogações e mudanças de prazo, arquiva chamadas encerradas e registra o histórico de cada alteração.</li>
            <li>Classifica o tema (áreas e linhas do PPGADM) e calcula a classificação estimada do periódico pela regra da Área 27.</li>
            <li>
              Chamadas confirmadas exigem fonte oficial e prazo localizado no texto; os demais casos ficam “em verificação” até a conferência humana. Datas de congressos e editais sempre passam pela
              equipe.
            </li>
            <li>
              {aiEnabled() ? (
                <>Um modelo de linguagem auxilia na leitura das páginas e no resumo em português. Toda informação extraída por ele é conferida com o trecho literal da fonte; nada é publicado com base apenas no modelo.</>
              ) : (
                <>O auxílio de modelo de linguagem está desativado nesta instalação: a extração é feita por regras determinísticas.</>
              )}
            </li>
            <li>{searchConfigured() ? "Consultas a uma API de busca autorizada complementam as fontes diretas." : "Consultas a APIs de busca estão desativadas nesta instalação."}</li>
          </ul>
          <h3>Regras de acesso às fontes</h3>
          <ul>
            <li>
              O robô se identifica como <code>{BOT_NAME}</code> (User-Agent: <code className="small">{userAgent()}</code>).
            </li>
            <li>Respeita o arquivo robots.txt de cada site, inclusive o intervalo mínimo entre requisições (Crawl-delay), e faz no máximo uma requisição a cada poucos segundos por domínio.</li>
            <li>Não contorna autenticação, CAPTCHA, paywall ou bloqueios. Respostas 403 e 429 são registradas como falha e a fonte é revista pela equipe.</li>
            <li>Administradores de sites que preferirem não ser consultados podem bloquear o robô no robots.txt ou escrever para a representação discente.</li>
          </ul>

          <h3>Últimas execuções</h3>
          {runs.length === 0 ? (
            <p className="muted">Nenhuma execução registrada ainda.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Início</th>
                    <th scope="col">Situação</th>
                    <th scope="col">Fontes</th>
                    <th scope="col">Itens novos</th>
                    <th scope="col">Atualizados</th>
                    <th scope="col">Falhas</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateTime(r.startedAt)}</td>
                      <td>{RUN_STATUS[r.status] ?? r.status}</td>
                      <td>{r.sourcesChecked}</td>
                      <td>{r.itemsNew}</td>
                      <td>{r.itemsUpdated}</td>
                      <td>{r.errorsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h3>Fontes ativas ({active.length})</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Fonte</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Finalidade</th>
                  <th scope="col">Última consulta bem-sucedida</th>
                </tr>
              </thead>
              <tbody>
                {active.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.kind === "search" ? s.name : <Ext href={s.url}>{s.name}</Ext>}
                      {s.official ? <span className="small muted"> — oficial</span> : null}
                    </td>
                    <td className="small">{KIND[s.kind] ?? s.kind}</td>
                    <td className="small">{TARGET[s.target] ?? s.target}</td>
                    <td className="small">{s.lastSuccessAt ? formatDateTime(s.lastSuccessAt) : <span className="muted">Ainda não consultada</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {inactive.length > 0 && (
            <details className="box">
              <summary>Fontes cadastradas, mas desativadas ({inactive.length})</summary>
              <p className="small muted">Fontes que bloqueiam acesso automatizado (robots.txt ou HTTP 403) ou que dependem de chave de API não configurada.</p>
              <ul className="small">
                {inactive.map((s) => (
                  <li key={s.id}>
                    <strong>{s.name}</strong>
                    {s.notes ? ` — ${s.notes}` : ""}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section className="section" aria-labelledby="dados">
          <h2 id="dados">Dados, privacidade e acessibilidade</h2>
          <p>
            Veja a <Link href="/privacidade">política de privacidade</Link> e a <Link href="/acessibilidade">declaração de acessibilidade</Link>. Registros marcados como{" "}
            <span className="tag tag-demo">Demonstrativo</span> são fictícios e servem apenas para ilustrar o funcionamento do portal.
          </p>
        </section>
      </div>
    </>
  );
}
