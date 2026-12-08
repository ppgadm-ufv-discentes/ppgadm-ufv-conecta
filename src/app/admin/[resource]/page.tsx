import Link from "next/link";
import { and, asc, desc, eq, getTableColumns, ilike, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { canAccess, canCreate } from "@/lib/admin/access";
import { getResource, resolveOptions } from "@/lib/admin/resources";
import { requireUser } from "@/lib/auth/session";
import { formatDateIso, formatDateTime } from "@/lib/dates";
import { Pagination } from "@/components/ui";

type Params = Promise<{ resource: string }>;
type SP = Promise<Record<string, string | string[] | undefined>>;
const PER_PAGE = 50;

export async function generateMetadata({ params }: { params: Params }) {
  const def = getResource((await params).resource);
  return { title: def?.label ?? "Cadastro" };
}

export default async function ResourceListPage({ params, searchParams }: { params: Params; searchParams: SP }) {
  const user = await requireUser();
  const def = getResource((await params).resource);
  if (!def) notFound();
  if (!canAccess(user, def)) {
    return (
      <>
        <h1>{def.label}</h1>
        <p className="notice notice-error">Seu perfil não tem acesso a este cadastro.</p>
      </>
    );
  }
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const st = typeof sp.situacao === "string" ? sp.situacao : "";
  const page = Math.max(1, Number(sp.pagina ?? 1) || 1);
  const cols = getTableColumns(def.table) as unknown as Record<string, PgColumn>;

  const where: SQL[] = [];
  if (q) where.push(or(...def.search.map((f) => ilike(sql`${cols[f]}::text`, `%${q}%`)))!);
  if (st && def.status) where.push(eq(cols[def.status.field], st));
  if (user.role === "comissao" && def.commissionScoped) where.push(eq(def.key === "comissoes" ? cols.id : cols.commissionId, user.commissionId ?? -1));
  const cond = where.length ? and(...where) : undefined;

  const [{ total }] = (await db.select({ total: sql<number>`count(*)::int` }).from(def.table).where(cond)) as { total: number }[];
  const order = def.orderBy.dir === "asc" ? asc(cols[def.orderBy.column]) : desc(cols[def.orderBy.column]);
  const rows = (await db.select().from(def.table).where(cond).orderBy(order, desc(cols.id)).limit(PER_PAGE).offset((page - 1) * PER_PAGE)) as Record<string, unknown>[];
  const options = await resolveOptions(def.fields);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  const cell = (c: (typeof def.columns)[number], row: Record<string, unknown>) => {
    const v = row[c.name];
    if (v == null || v === "") return <span className="muted">—</span>;
    switch (c.format) {
      case "date":
        return formatDateIso(String(v));
      case "datetime":
        return v instanceof Date ? formatDateTime(v) : String(v);
      case "bool":
        return v ? "Sim" : "Não";
      case "count":
        return Array.isArray(v) ? v.length : 0;
      case "option":
        return c.options?.[String(v)] ?? String(v);
      default:
        return options[c.name]?.[String(v)] ?? String(v);
    }
  };

  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (st) u.set("situacao", st);
    u.set("pagina", String(p));
    return `/admin/${def.key}?${u}`;
  };

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{def.label}</h1>
        {canCreate(user, def) && (
          <Link className="btn btn-small" href={`/admin/${def.key}/novo`}>
            Novo(a) {def.singular}
          </Link>
        )}
      </div>
      {def.description && <p className="small muted">{def.description}</p>}
      {sp.excluido && <p className="notice notice-ok">Registro excluído.</p>}
      <form method="get" className="admin-filter" role="search">
        <div className="field">
          <label htmlFor="q">Buscar</label>
          <input id="q" name="q" type="search" defaultValue={q} />
        </div>
        {def.status && (
          <div className="field">
            <label htmlFor="situacao">Situação</label>
            <select id="situacao" name="situacao" defaultValue={st}>
              <option value="">Todas</option>
              {Object.entries(def.status.options).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        )}
        <button className="btn btn-quiet btn-small" type="submit">
          Filtrar
        </button>
      </form>
      <p className="small" role="status">
        {total} registro(s)
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {def.columns.map((c) => (
                <th key={c.name} scope="col">
                  {c.label}
                </th>
              ))}
              {def.demo && <th scope="col">Demo</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.id)}>
                {def.columns.map((c, i) => (
                  <td key={c.name}>{i === 0 ? <Link href={`/admin/${def.key}/${r.id}`}>{cell(c, r) || "(sem título)"}</Link> : cell(c, r)}</td>
                ))}
                {def.demo && <td>{r.isDemo ? <span className="tag tag-demo">Demonstrativo</span> : ""}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={pages} makeHref={qs} />
    </>
  );
}
