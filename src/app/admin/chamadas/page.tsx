import Link from "next/link";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { calls, journals } from "@/db/schema";
import { Pagination } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { CALL_STATUS, CALL_TYPES } from "@/lib/catalog";
import { formatDateIso, formatDateTime } from "@/lib/dates";

export const metadata = { title: "Chamadas encontradas" };
const PER_PAGE = 40;

export default async function CallsQueuePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("radar.review");
  const sp = await searchParams;
  const status = sp.situacao ?? "pendente_revisao";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(sp.pagina ?? 1) || 1);
  const where: SQL[] = [];
  if (status !== "todas") where.push(eq(calls.status, status));
  if (q) where.push(or(ilike(calls.titleOriginal, `%${q}%`), ilike(journals.title, `%${q}%`))!);
  const cond = where.length ? and(...where) : undefined;
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(calls).leftJoin(journals, eq(journals.id, calls.journalId)).where(cond);
  const rows = await db
    .select({ c: calls, j: journals })
    .from(calls)
    .leftJoin(journals, eq(journals.id, calls.journalId))
    .where(cond)
    .orderBy(desc(calls.firstSeenAt))
    .limit(PER_PAGE)
    .offset((page - 1) * PER_PAGE);
  const qs = (p: number) => `/admin/chamadas?${new URLSearchParams({ situacao: status, ...(q ? { q } : {}), pagina: String(p) })}`;

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Chamadas de periódicos</h1>
        <Link className="btn btn-small" href="/admin/chamadas/nova">
          Cadastrar chamada
        </Link>
      </div>
      <p className="small muted">
        Itens encontrados pelo monitoramento ficam “em verificação” quando falta evidência (fonte oficial, prazo com ano, periódico identificado). Confira no link oficial antes de confirmar.
      </p>
      <form method="get" className="admin-filter">
        <div className="field">
          <label htmlFor="situacao">Situação</label>
          <select id="situacao" name="situacao" defaultValue={status}>
            {Object.entries(CALL_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
            <option value="todas">Todas</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="q">Buscar</label>
          <input id="q" name="q" type="search" defaultValue={q} />
        </div>
        <button className="btn btn-quiet btn-small" type="submit">
          Filtrar
        </button>
      </form>
      <p className="small" role="status">
        {total} chamada(s)
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Chamada</th>
              <th scope="col">Periódico</th>
              <th scope="col">Tipo</th>
              <th scope="col">Prazo</th>
              <th scope="col">Motivo da revisão</th>
              <th scope="col">Encontrada em</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, j }) => (
              <tr key={c.id}>
                <td>
                  <Link href={`/admin/chamadas/${c.id}`}>{c.titleOriginal}</Link>
                  {c.extended && <span className="tag tag-strong small"> prorrogada</span>}
                </td>
                <td className="small">{j ? j.acronym || j.title : <span className="muted">Não identificado</span>}</td>
                <td className="small">{CALL_TYPES[c.callType] ?? c.callType}</td>
                <td className="small">{c.deadline ? formatDateIso(c.deadline) : "—"}</td>
                <td className="small">{c.reviewReasons.join("; ") || "—"}</td>
                <td className="small">{formatDateTime(c.firstSeenAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PER_PAGE))} makeHref={qs} />
    </>
  );
}
