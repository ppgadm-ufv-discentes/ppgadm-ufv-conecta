import Link from "next/link";
import { and, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { concursos, monitorErrors, sources, usageCounters } from "@/db/schema";
import { requirePermission } from "@/lib/auth/session";
import { STATUS } from "@/lib/concursos/catalog";
import { addDaysIso, todayIso } from "@/lib/dates";
import { normalizeTitle, titleSimilarity } from "@/lib/text";
import { checkConcursoUrlAction, discardDuplicateAction, runConcursosAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Concursos: coleta e indicadores" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ConcursosMonitorPage({ searchParams }: { searchParams: SP }) {
  await requirePermission("radar.review");
  const sp = await searchParams;
  const n = sql<number>`count(*)::int`;
  const srcs = await db.select().from(sources).where(eq(sources.target, "concursos")).orderBy(sources.id);
  const srcIds = srcs.map((s) => s.id);
  const [byStatus, unconfirmed, withPending, errors, usage, rows] = await Promise.all([
    db.select({ status: concursos.status, n }).from(concursos).groupBy(concursos.status),
    db.select({ n }).from(concursos).where(and(eq(concursos.status, "pendente_revisao"), eq(concursos.confirmedOfficial, false))),
    db.select({ n }).from(concursos).where(sql`${concursos.pendingChanges} <> '{}'::jsonb`),
    srcIds.length ? db.select().from(monitorErrors).where(inArray(monitorErrors.sourceId, srcIds)).orderBy(desc(monitorErrors.id)).limit(30) : Promise.resolve([]),
    db.select({ key: usageCounters.key, n: sql<number>`sum(${usageCounters.n})::int` }).from(usageCounters).where(and(gte(usageCounters.day, addDaysIso(todayIso(), -30)), sql`${usageCounters.key} like 'concursos:%'`)).groupBy(usageCounters.key),
    db.select({ id: concursos.id, title: concursos.title, institution: concursos.institution, editalNumber: concursos.editalNumber, editalYear: concursos.editalYear, status: concursos.status, confirmedOfficial: concursos.confirmedOfficial }).from(concursos).where(ne(concursos.status, "descartado")),
  ]);
  // Possíveis duplicados: mesma instituição e mesmo edital, ou títulos muito parecidos
  const dups: [typeof rows[number], typeof rows[number]][] = [];
  for (let i = 0; i < rows.length && dups.length < 30; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i],
        b = rows[j];
      const sameEdital = a.editalNumber && a.editalNumber === b.editalNumber && a.editalYear === b.editalYear && normalizeTitle(a.institution) === normalizeTitle(b.institution);
      if (sameEdital || titleSimilarity(normalizeTitle(`${a.institution} ${a.title}`), normalizeTitle(`${b.institution} ${b.title}`)) >= 0.8) dups.push([a, b]);
    }
  const count = (st: string) => byStatus.find((r) => r.status === st)?.n ?? 0;
  const erro = typeof sp.erro === "string" ? sp.erro : null;

  return (
    <div>
      <h1>Concursos: coleta e indicadores</h1>
      {sp.ok === "executando" && <p className="notice notice-ok">Busca iniciada em segundo plano. Atualize esta página em alguns minutos.</p>}
      {sp.ok === "descartado" && <p className="notice notice-ok">Registro marcado como duplicado.</p>}
      {erro && <p className="notice notice-error">{erro === "em-andamento" ? "Já há uma execução em andamento." : erro === "url" ? "Informe um endereço completo (https://…)." : erro === "sem-fontes" ? "Nenhuma fonte de concursos ativa." : `Não foi possível concluir: ${erro}`}</p>}

      <h2>Indicadores</h2>
      <div className="table-wrap">
        <table className="data-table">
          <tbody>
            {Object.entries(STATUS).map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{v}</th>
                <td>{k === "pendente_revisao" ? <Link href="/admin/concursos?situacao=pendente_revisao">{count(k)}</Link> : count(k)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">Pendentes ainda sem edital oficial vinculado</th>
              <td>{unconfirmed[0]?.n ?? 0}</td>
            </tr>
            <tr>
              <th scope="row">Com alterações detectadas aguardando conferência</th>
              <td>{withPending[0]?.n ?? 0}</td>
            </tr>
            {usage.map((u) => (
              <tr key={u.key}>
                <th scope="row">Acessos (30 dias): {u.key.replace("concursos:", "")}</th>
                <td>{u.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Contadores de uso anônimos (sem identificação de pessoas).</p>

      <h2>Buscas manuais</h2>
      <form action={runConcursosAction} className="btn-row">
        <button className="btn" type="submit">
          Executar agora as fontes de concursos
        </button>
      </form>
      <form action={checkConcursoUrlAction} className="form">
        <div className="field">
          <label htmlFor="c-url">Ler uma página oficial de concurso (cria ou atualiza o registro para conferência)</label>
          <input id="c-url" name="url" type="url" required placeholder="https://…" />
        </div>
        <button className="btn btn-secondary" type="submit">
          Ler página
        </button>
      </form>

      <h2>Fontes de concursos</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Fonte</th>
              <th scope="col">Tipo</th>
              <th scope="col">Ativa</th>
              <th scope="col">Última consulta</th>
              <th scope="col">Último sucesso</th>
              <th scope="col">Itens</th>
              <th scope="col">Erro</th>
            </tr>
          </thead>
          <tbody>
            {srcs.map((s) => (
              <tr key={s.id}>
                <td>
                  <Link href={`/admin/fontes/${s.id}`}>{s.name}</Link>
                </td>
                <td>{s.kind}</td>
                <td>{s.active ? "Sim" : "Não"}</td>
                <td className="small">{s.lastCheckedAt?.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) ?? "—"}</td>
                <td className="small">{s.lastSuccessAt?.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) ?? "—"}</td>
                <td>{s.itemsFound}</td>
                <td className="small">{s.lastError ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small">
        <Link href="/admin/fontes/novo">Cadastrar nova fonte</Link> (escolha a finalidade “Concursos e carreiras”). Fontes de busca na web exigem a variável BRAVE_SEARCH_API_KEY.
      </p>

      <h2>Erros recentes</h2>
      {errors.length === 0 ? (
        <p className="muted">Nenhum erro registrado.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Tipo</th>
                <th scope="col">Endereço</th>
                <th scope="col">Mensagem</th>
              </tr>
            </thead>
            <tbody>
              {errors.map((e) => (
                <tr key={e.id}>
                  <td className="small">{e.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td>
                  <td>{e.errorType}</td>
                  <td className="small">{e.url}</td>
                  <td className="small">{e.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="duplicados">Possíveis duplicados</h2>
      {dups.length === 0 ? (
        <p className="muted">Nenhum par suspeito.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Registro A</th>
                <th scope="col">Registro B</th>
              </tr>
            </thead>
            <tbody>
              {dups.map(([a, b]) => (
                <tr key={`${a.id}-${b.id}`}>
                  {[a, b].map((x) => (
                    <td key={x.id}>
                      <Link href={`/admin/concursos/${x.id}`}>
                        #{x.id} {x.institution}: {x.title}
                      </Link>
                      <div className="small muted">
                        {STATUS[x.status]} · {x.confirmedOfficial ? "oficial" : "não confirmado"}
                      </div>
                      <form action={discardDuplicateAction}>
                        <input type="hidden" name="concursoId" value={x.id} />
                        <button className="btn btn-quiet btn-small" type="submit">
                          Descartar este como duplicado
                        </button>
                      </form>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
