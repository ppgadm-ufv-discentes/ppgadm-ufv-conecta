import Link from "next/link";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { calls, congresses, events, indicatorImports, monitorErrors, opportunities, sources, suggestions, users } from "@/db/schema";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { SUGGESTION_KINDS } from "@/lib/catalog";
import { addDaysIso, formatDateTime, relativeTimePt, startOfDayUtc, todayIso } from "@/lib/dates";
import { aiEnabled } from "@/lib/monitor/ai";
import { searchConfigured } from "@/lib/monitor/runner";
import { getSchedule } from "@/lib/monitor/schedule";
import { emailConfigured } from "@/lib/newsletter/email";
import { lastMonitorRun, upcomingDeadlines } from "@/lib/queries";

export const metadata = { title: "Painel" };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayIso();
  const n = sql<number>`count(*)::int`;
  const [[openCalls], [reviewCalls], [confCongresses], [nextEvents], [pendingSug], [activeSources], [failingSources], [demoUsers], [imports], [pendingOpp], run, deadlines7, schedule] = await Promise.all([
    db.select({ n }).from(calls).where(eq(calls.status, "confirmada")),
    db.select({ n }).from(calls).where(eq(calls.status, "pendente_revisao")),
    db.select({ n }).from(congresses).where(eq(congresses.status, "confirmado")),
    db.select({ n }).from(events).where(and(eq(events.status, "publicado"), gte(events.startsAt, startOfDayUtc(today)), lte(events.startsAt, startOfDayUtc(addDaysIso(today, 30))))),
    db.select({ n }).from(suggestions).where(eq(suggestions.status, "pendente")),
    db.select({ n }).from(sources).where(eq(sources.active, true)),
    db.select({ n }).from(sources).where(and(eq(sources.active, true), gte(sources.consecutiveFailures, 3))),
    db.select({ n }).from(users).where(sql`${users.email} like '%@exemplo.test'`),
    db.select({ n }).from(indicatorImports).where(eq(indicatorImports.status, "ativo")),
    db.select({ n }).from(opportunities).where(eq(opportunities.status, "pendente_revisao")),
    lastMonitorRun(),
    upcomingDeadlines(7),
    getSchedule(),
  ]);
  const [latestSug, latestCalls, latestErrors] = await Promise.all([
    can(user.role, "suggestions.review") ? db.select().from(suggestions).where(eq(suggestions.status, "pendente")).orderBy(desc(suggestions.id)).limit(5) : Promise.resolve([]),
    can(user.role, "radar.review") ? db.select().from(calls).where(eq(calls.status, "pendente_revisao")).orderBy(desc(calls.firstSeenAt)).limit(5) : Promise.resolve([]),
    can(user.role, "monitor.run") && run ? db.select().from(monitorErrors).where(eq(monitorErrors.runId, run.id)).orderBy(desc(monitorErrors.id)).limit(5) : Promise.resolve([]),
  ]);

  const warnings: React.ReactNode[] = [];
  if (can(user.role, "settings.manage")) {
    if (!process.env.CRON_SECRET) warnings.push(<>CRON_SECRET não configurado: o agendador externo não consegue acionar o monitoramento. Veja o guia de publicação.</>);
    if (!emailConfigured()) warnings.push(<>Serviço de e-mail não configurado: o boletim e os avisos à equipe não são enviados.</>);
    if (!imports?.n) warnings.push(<>Nenhuma lista de indicadores importada: todos os periódicos aparecem “sem classificação verificada”. <Link href="/admin/classificacao">Importar listas</Link>.</>);
    if (demoUsers?.n) warnings.push(<>Há dados e conta demonstrativos. Antes de divulgar o portal, remova-os em <Link href="/admin/configuracoes">Configurações</Link>.</>);
  }
  const runAge = run ? Date.now() - (run.finishedAt ?? run.startedAt).getTime() : null;
  if (schedule.enabled && (runAge === null || runAge > 8 * 3600_000)) warnings.push(<>O monitoramento não termina uma execução há mais de 8 horas. Verifique o agendador externo e a página de <Link href="/admin/monitoramento">Monitoramento</Link>.</>);

  return (
    <>
      <h1>Painel</h1>
      {sp.erro === "permissao" && <p className="notice notice-error">Seu perfil não tem permissão para acessar aquela página.</p>}
      {warnings.length > 0 && (
        <div className="notice notice-warn">
          <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="kpis" role="list">
        <div role="listitem">
          <span className="v">{openCalls?.n ?? 0}</span>
          <span className="l">Chamadas abertas confirmadas</span>
        </div>
        <div role="listitem">
          <span className="v">{reviewCalls?.n ?? 0}</span>
          <span className="l">Chamadas aguardando revisão</span>
        </div>
        <div role="listitem">
          <span className="v">{confCongresses?.n ?? 0}</span>
          <span className="l">Congressos com datas confirmadas</span>
        </div>
        <div role="listitem">
          <span className="v">{nextEvents?.n ?? 0}</span>
          <span className="l">Atividades nos próximos 30 dias</span>
        </div>
        <div role="listitem">
          <span className="v">{deadlines7.length}</span>
          <span className="l">Prazos nos próximos 7 dias</span>
        </div>
        <div role="listitem">
          <span className="v">{pendingSug?.n ?? 0}</span>
          <span className="l">Sugestões pendentes</span>
        </div>
        <div role="listitem">
          <span className="v">{pendingOpp?.n ?? 0}</span>
          <span className="l">Editais em verificação</span>
        </div>
        <div role="listitem">
          <span className="v">{run ? relativeTimePt(run.finishedAt ?? run.startedAt) : "—"}</span>
          <span className="l">Última busca automática{run ? ` (${formatDateTime(run.finishedAt ?? run.startedAt)})` : ""}</span>
        </div>
        <div role="listitem">
          <span className="v">
            {activeSources?.n ?? 0}
            {failingSources?.n ? <small className="small"> ({failingSources.n} com falhas)</small> : null}
          </span>
          <span className="l">Fontes ativas</span>
        </div>
      </div>

      <div className="grid-2">
        {can(user.role, "suggestions.review") && (
          <section className="section">
            <div className="section-head">
              <h2>Sugestões pendentes</h2>
              <Link className="more" href="/admin/sugestoes">
                Todas
              </Link>
            </div>
            {latestSug.length ? (
              <ul className="item-list">
                {latestSug.map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/sugestoes/${s.id}`}>{s.title}</Link>
                    <p className="item-meta">
                      <span>{SUGGESTION_KINDS[s.kind] ?? s.kind}</span>
                      <span>{formatDateTime(s.createdAt)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Nenhuma sugestão pendente.</p>
            )}
          </section>
        )}
        {can(user.role, "radar.review") && (
          <section className="section">
            <div className="section-head">
              <h2>Chamadas para revisar</h2>
              <Link className="more" href="/admin/chamadas">
                Fila completa
              </Link>
            </div>
            {latestCalls.length ? (
              <ul className="item-list">
                {latestCalls.map((c) => (
                  <li key={c.id}>
                    <Link href={`/admin/chamadas/${c.id}`}>{c.titleOriginal}</Link>
                    <p className="item-meta">
                      <span>{c.reviewReasons[0] ?? "Verificação pendente"}</span>
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Fila vazia.</p>
            )}
          </section>
        )}
      </div>

      {can(user.role, "monitor.run") && (
        <section className="section">
          <div className="section-head">
            <h2>Última execução do monitoramento</h2>
            <Link className="more" href="/admin/monitoramento">
              Detalhes
            </Link>
          </div>
          {run ? (
            <p className="small">
              {formatDateTime(run.startedAt)} — {run.status.replace(/_/g, " ")}: {run.sourcesChecked} fontes, {run.itemsNew} novos, {run.itemsUpdated} atualizados, {run.errorsCount} falhas.
              {run.notes ? ` ${run.notes}.` : ""}
            </p>
          ) : (
            <p className="small muted">Nenhuma execução registrada.</p>
          )}
          {latestErrors.length > 0 && (
            <ul className="small">
              {latestErrors.map((e) => (
                <li key={e.id}>
                  {e.errorType}
                  {e.httpStatus ? ` ${e.httpStatus}` : ""} — {e.url ?? "fonte"}: {e.message.slice(0, 160)}
                </li>
              ))}
            </ul>
          )}
          <p className="small muted">
            Assistência por IA: {aiEnabled() ? "ativada (validada por trechos literais)" : "desativada"} · API de busca: {searchConfigured() ? "configurada" : "não configurada"} · Agenda:{" "}
            {schedule.enabled ? schedule.hours.map((h) => `${h}h`).join(", ") : "pausada"}
          </p>
        </section>
      )}
    </>
  );
}
