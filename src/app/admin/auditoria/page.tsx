import Link from "next/link";
import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { auditLog, users } from "@/db/schema";
import { Pagination } from "@/components/ui";
import { requirePermission } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Registro de auditoria" };
const PER_PAGE = 50;

/** Caminho do registro afetado no painel, quando houver. */
function entityHref(entity: string | null, id: string | null) {
  if (!entity || !id) return null;
  if (["monitoramento", "configuracoes", "exportar", "boletim", "classificacao"].includes(entity)) return null;
  if (entity === "usuarios") return `/admin/usuarios#u${id}`;
  return `/admin/${entity}/${id}`;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("users.manage");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.pagina ?? 1) || 1);
  const userId = Number(sp.usuario) || null;
  const entity = (sp.area ?? "").replace(/[^a-z_-]/g, "").slice(0, 40);
  const where: SQL[] = [];
  if (userId) where.push(eq(auditLog.userId, userId));
  if (entity) where.push(eq(auditLog.entity, entity));
  const cond = where.length ? and(...where) : undefined;
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(auditLog).where(cond);
  const rows = await db
    .select({ a: auditLog, name: users.name })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.userId))
    .where(cond)
    .orderBy(desc(auditLog.id))
    .limit(PER_PAGE)
    .offset((page - 1) * PER_PAGE);
  const people = await db.select({ id: users.id, name: users.name }).from(users).orderBy(users.name);
  const areas = (await db.selectDistinct({ e: auditLog.entity }).from(auditLog)).map((r) => r.e).filter(Boolean) as string[];
  const href = (p: number) => `/admin/auditoria?${new URLSearchParams({ ...(userId ? { usuario: String(userId) } : {}), ...(entity ? { area: entity } : {}), pagina: String(p) })}`;

  return (
    <>
      <h1>Registro de auditoria</h1>
      <p className="small muted">Ações realizadas no painel (criação, edição, publicação, exclusão, exportações, acessos). O registro não pode ser editado pelo painel.</p>
      <form method="get" className="admin-filter">
        <div className="field">
          <label htmlFor="usuario">Pessoa</label>
          <select id="usuario" name="usuario" defaultValue={userId ? String(userId) : ""}>
            <option value="">Todas</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="area">Área</label>
          <select id="area" name="area" defaultValue={entity}>
            <option value="">Todas</option>
            {areas.sort().map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-quiet btn-small" type="submit">
          Filtrar
        </button>
      </form>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Quando</th>
              <th scope="col">Pessoa</th>
              <th scope="col">Ação</th>
              <th scope="col">Registro</th>
              <th scope="col">Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ a, name }) => {
              const link = entityHref(a.entity, a.entityId);
              return (
                <tr key={a.id}>
                  <td className="small">{formatDateTime(a.createdAt)}</td>
                  <td className="small">{name ?? (a.userId ? `#${a.userId}` : "Sistema")}</td>
                  <td className="small">{a.action.replace(/_/g, " ")}</td>
                  <td className="small">
                    {a.entity ?? "—"}
                    {a.entityId ? link ? <> · <Link href={link}>#{a.entityId}</Link></> : ` #${a.entityId}` : ""}
                  </td>
                  <td className="small code">{a.details ? JSON.stringify(a.details).slice(0, 200) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={Math.max(1, Math.ceil(total / PER_PAGE))} makeHref={href} />
    </>
  );
}
