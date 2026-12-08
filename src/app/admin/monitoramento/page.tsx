import Link from "next/link";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { monitorErrors, monitorRuns, sources } from "@/db/schema";
import { UrlCheckForm, WebSearchForm } from "@/components/admin/MonitorTools";
import { Pagination } from "@/components/ui";
import { callFormOptions } from "@/lib/admin/call-form-data";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime, formatTime } from "@/lib/dates";
import { aiEnabled, aiModel } from "@/lib/monitor/ai";
import { isMonitorRunning, searchConfigured } from "@/lib/monitor/runner";
import { getSchedule, nextSlots } from "@/lib/monitor/schedule";
import { runNowAction, saveScheduleAction } from "./actions";

export const metadata = { title: "Monitoramento" };

const RUN_STATUS: Record<string, string> = {
  executando: "Executando",
  concluida: "Concluída",
  concluida_com_erros: "Concluída com erros",
  parcial: "Parcial (continua no próximo horário)",
  falhou: "Falhou",
  ignorada: "Ignorada",
};
const TRIGGER: Record<string, string> = { agendado: "Agendada", manual: "Manual (painel)", api: "API", teste: "Teste" };
const ERROR_TYPE: Record<string, string> = { http: "Erro HTTP", robots: "Bloqueado por robots.txt", timeout: "Tempo esgotado", rede: "Rede", tamanho: "Página grande demais", parse: "Leitura", ia: "IA", outro: "Outro" };
const OK_MSG: Record<string, string> = {
  executando: "Execução iniciada em segundo plano. Atualize esta página em alguns minutos para ver o resultado.",
  agenda: "Agenda salva.",
};
const ERR_MSG: Record<string, string> = {
  "em-andamento": "Já existe uma execução em andamento. Aguarde a conclusão.",
  horarios: "Selecione ao menos um horário ou desative o monitoramento automático.",
};
const PER_PAGE = 30;

export default async function MonitorPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("monitor.run");
  const sp = await searchParams;
  const runFilter = Number(sp.execucao) || null;
  const errPage = Math.max(1, Number(sp.pagina ?? 1) || 1);
  const [sched, running, runs, opts] = await Promise.all([getSchedule(), isMonitorRunning(), db.select().from(monitorRuns).orderBy(desc(monitorRuns.id)).limit(20), callFormOptions()]);
  const errWhere = runFilter ? eq(monitorErrors.runId, runFilter) : gt(monitorErrors.createdAt, new Date(Date.now() - 30 * 86_400_000));
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(monitorErrors).where(errWhere);
  const errors = await db
    .select({ e: monitorErrors, sourceName: sources.name })
    .from(monitorErrors)
    .leftJoin(sources, eq(sources.id, monitorErrors.sourceId))
    .where(errWhere)
    .orderBy(desc(monitorErrors.id))
    .limit(PER_PAGE)
    .offset((errPage - 1) * PER_PAGE);
  const failing = await db
    .select({ id: sources.id, name: sources.name, failures: sources.consecutiveFailures, lastError: sources.lastError })
    .from(sources)
    .where(and(eq(sources.active, true), gt(sources.consecutiveFailures, 2)))
    .orderBy(desc(sources.consecutiveFailures))
    .limit(15);
  const next = nextSlots(new Date(), sched, 3);
  const canManage = can(user.role, "monitor.manage");
  const errHref = (p: number) => `/admin/monitoramento?${new URLSearchParams({ ...(runFilter ? { execucao: String(runFilter) } : {}), pagina: String(p) })}#falhas`;

  return (
    <>
      <h1>Monitoramento automático</h1>
      {sp.ok && <p className="notice notice-ok">{OK_MSG[sp.ok] ?? "Feito."}</p>}
      {sp.erro && <p className="notice notice-error">{ERR_MSG[sp.erro] ?? "Não foi possível concluir a ação."}</p>}

      <div className="layout-2col">
        <div>
          <section className="section">
            <h2>Situação</h2>
            <dl className="dl-grid">
              <dt>Buscas automáticas</dt>
              <dd>{sched.enabled ? `Ativas, às ${sched.hours.map((h) => `${h}h`).join(", ")} (horário de Brasília)` : "Desativadas"}</dd>
              <dt>Próximos horários</dt>
              <dd>{sched.enabled && next.length ? next.map((d) => `${formatDateTime(d)}`).join(" · ") : "—"}</dd>
              <dt>Execução em andamento</dt>
              <dd>{running ? "Sim" : "Não"}</dd>
              <dt>Agendador externo</dt>
              <dd>
                {process.env.CRON_SECRET ? "Chave CRON_SECRET configurada" : <strong>CRON_SECRET não configurada: as buscas agendadas não serão disparadas</strong>}
                <div className="small muted">
                  O agendador (GitHub Actions, cron do servidor ou cron-job.org) chama <code>/api/cron/tick</code> a cada hora; o portal decide se há horário pendente.
                </div>
              </dd>
              <dt>Assistência de IA</dt>
              <dd>{aiEnabled() ? `Ativa (${aiModel()}), usada só para extrair campos de páginas, com validação contra o texto original` : "Desativada (extração por regras)"}</dd>
              <dt>Busca na web</dt>
              <dd>{searchConfigured() ? "Configurada (API oficial do Brave Search)" : "Não configurada"}</dd>
            </dl>
            <form action={runNowAction}>
              <button className="btn btn-small" type="submit" disabled={running}>
                Executar agora (todas as fontes ativas)
              </button>
            </form>
            <p className="small muted">
              Para verificar uma única fonte, abra-a em <Link href="/admin/fontes">Fontes monitoradas</Link>.
            </p>
          </section>

          <section className="section">
            <h2>Execuções recentes</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Início</th>
                    <th scope="col">Origem</th>
                    <th scope="col">Situação</th>
                    <th scope="col">Fontes</th>
                    <th scope="col">Itens</th>
                    <th scope="col">Novos</th>
                    <th scope="col">Atualizados</th>
                    <th scope="col">Falhas</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td>{r.id}</td>
                      <td className="small">
                        {formatDateTime(r.startedAt)}
                        {r.finishedAt ? ` – ${formatTime(r.finishedAt)}` : ""}
                      </td>
                      <td className="small">
                        {TRIGGER[r.trigger] ?? r.trigger}
                        {r.slot ? ` (${r.slot.slice(11)}h)` : ""}
                      </td>
                      <td className="small">
                        {RUN_STATUS[r.status] ?? r.status}
                        {r.notes && <div className="muted">{r.notes}</div>}
                      </td>
                      <td>{r.sourcesChecked}</td>
                      <td>{r.itemsFound}</td>
                      <td>{r.itemsNew}</td>
                      <td>{r.itemsUpdated}</td>
                      <td>{r.errorsCount ? <Link href={`/admin/monitoramento?execucao=${r.id}#falhas`}>{r.errorsCount}</Link> : 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {runs.length === 0 && <p className="muted">Nenhuma execução registrada ainda.</p>}
          </section>

          <section className="section" id="falhas">
            <h2>{runFilter ? `Falhas da execução #${runFilter}` : "Falhas dos últimos 30 dias"}</h2>
            {runFilter && (
              <p className="small">
                <Link href="/admin/monitoramento#falhas">Ver todas as falhas recentes</Link>
              </p>
            )}
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Quando</th>
                    <th scope="col">Fonte</th>
                    <th scope="col">Tipo</th>
                    <th scope="col">Mensagem</th>
                  </tr>
                </thead>
                <tbody>
                  {errors.map(({ e, sourceName }) => (
                    <tr key={e.id}>
                      <td className="small">{formatDateTime(e.createdAt)}</td>
                      <td className="small">{e.sourceId ? <Link href={`/admin/fontes/${e.sourceId}`}>{sourceName ?? `#${e.sourceId}`}</Link> : "—"}</td>
                      <td className="small">
                        {ERROR_TYPE[e.errorType] ?? e.errorType}
                        {e.httpStatus ? ` ${e.httpStatus}` : ""}
                      </td>
                      <td className="small">
                        {e.message}
                        {e.url && <div className="muted code">{e.url}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {errors.length === 0 && <p className="muted">Nenhuma falha registrada.</p>}
            <Pagination page={errPage} pages={Math.max(1, Math.ceil(total / PER_PAGE))} makeHref={errHref} />
          </section>
        </div>

        <aside>
          {canManage && (
            <section className="section box">
              <h2 style={{ fontSize: "1.05rem" }}>Agenda</h2>
              <form action={saveScheduleAction} className="form">
                <label className="check">
                  <input type="checkbox" name="enabled" defaultChecked={sched.enabled} /> <span>Buscas automáticas ativas</span>
                </label>
                <fieldset>
                  <legend>Horários (Brasília)</legend>
                  <div className="hours-grid">
                    {Array.from({ length: 24 }, (_, h) => (
                      <label key={h} className="check">
                        <input type="checkbox" name="hours" value={h} defaultChecked={sched.hours.includes(h)} /> <span>{String(h).padStart(2, "0")}h</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <p className="hint">Padrão: 6h, 12h e 18h. Mais horários aumentam o número de acessos aos sites monitorados.</p>
                <button className="btn btn-small" type="submit">
                  Salvar agenda
                </button>
              </form>
            </section>
          )}

          {failing.length > 0 && (
            <section className="section">
              <h2 style={{ fontSize: "1.05rem" }}>Fontes com falhas seguidas</h2>
              <ul className="item-list small">
                {failing.map((f) => (
                  <li key={f.id}>
                    <Link href={`/admin/fontes/${f.id}`}>{f.name}</Link> — {f.failures} falhas
                    {f.lastError && <div className="muted">{f.lastError}</div>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <section className="section">
        <h2>Busca manual</h2>
        <div className="grid-2">
          <div>
            <h3>Analisar um endereço</h3>
            <p className="small muted">Mostra o que o robô identifica numa página de chamada. Marque “Registrar” para enviá-la à fila de revisão.</p>
            <UrlCheckForm key={sp.url ?? ""} journals={opts.journals} callTypes={opts.callTypes} initialUrl={sp.url ?? ""} />
          </div>
          <div>
            <h3>Buscar na web</h3>
            <WebSearchForm enabled={searchConfigured()} />
          </div>
        </div>
      </section>
    </>
  );
}
