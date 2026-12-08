import Link from "next/link";
import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { suggestions } from "@/db/schema";
import { Pagination } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { SUGGESTION_KINDS } from "@/lib/catalog";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Sugestões recebidas" };
const PER_PAGE = 40;
const STATUS_LABEL: Record<string, string> = { pendente: "Pendente", aprovada: "Aprovada", rejeitada: "Rejeitada" };

export default async function SuggestionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("suggestions.review");
  const sp = await searchParams;
  const status = sp.situacao ?? "pendente";
  const kind = sp.tipo && sp.tipo in SUGGESTION_KINDS ? sp.tipo : "";
  const page = Math.max(1, Number(sp.pagina ?? 1) || 1);
  const where: SQL[] = [];
  if (status in STATUS_LABEL) where.push(eq(suggestions.status, status));
  if (kind) where.push(eq(suggestions.kind, kind));
  const cond = where.length ? and(...where) : undefined;
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(suggestions).where(cond);
  const rows = await db
    .select()
    .from(suggestions)
    .where(cond)
    .orderBy(desc(suggestions.createdAt))
    .limit(PER_PAGE)
    .offset((page - 1) * PER_PAGE);
  const qs = (p: number) => `/admin/sugestoes?${new URLSearchParams({ situacao: status, ...(kind ? { tipo: kind } : {}), pagina: String(p) })}`;

  return (
    <>
      <h1>Sugestões recebidas</h1>
      <p className="small muted">
        Sugestões enviadas pelo formulário público. Nada é publicado sem que a equipe confira as informações e crie o registro correspondente.
      </p>
      {sp.excluida && <p className="notice notice-ok">Sugestão excluída definitivamente.</p>}
      <form method="get" className="admin-filter">
        <div className="field">
          <label htmlFor="situacao">Situação</label>
          <select id="situacao" name="situacao" defaultValue={status}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
            <option value="todas">Todas</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={kind}>
            <option value="">Todos</option>
            {Object.entries(SUGGESTION_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-quiet btn-small" type="submit">
          Filtrar
        </button>
      </form>
      <p className="small" role="status">
        {total} sugestão(ões)
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Título</th>
              <th scope="col">Tipo</th>
              <th scope="col">Enviada por</th>
              <th scope="col">Recebida em</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td>
                  <Link href={`/admin/sugestoes/${s.id}`}>{s.title}</Link>
                </td>
                <td className="small">{SUGGESTION_KINDS[s.kind] ?? s.kind}</td>
                <td className="small">{s.submitterName}</td>
                <td className="small">{formatDateTime(s.createdAt)}</td>
                <td className="small">
                  {STATUS_LABEL[s.status] ?? s.status}
                  {s.createdEntity && s.createdEntityId ? " · registro criado" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="muted">Nenhuma sugestão nesta situação.</p>}
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PER_PAGE))} makeHref={qs} />
    </>
  );
}
