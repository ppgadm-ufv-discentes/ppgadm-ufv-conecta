import Link from "next/link";
import type { ReactNode } from "react";
import { CALL_STATUS, LEVELS } from "@/lib/catalog";
import { daysUntil, describeDaysLeft, formatDateIso, zonedParts } from "@/lib/dates";

const MONTH_ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav className="breadcrumbs" aria-label="Você está em">
      <ol>
        <li>
          <Link href="/">Início</Link>
        </li>
        {items.map((it, i) => (
          <li key={i}>{it.href ? <Link href={it.href}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({ title, lead, crumbs, children }: { title: string; lead?: ReactNode; crumbs?: { href?: string; label: string }[]; children?: ReactNode }) {
  return (
    <div className="page-header">
      <div className="container">
        <Breadcrumbs items={crumbs ?? [{ label: title }]} />
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
        {children}
      </div>
    </div>
  );
}

export function CategoryTag({ name, color }: { name: string; color: string }) {
  return (
    <span className="tag">
      <span className="cat-dot" style={{ background: color }} aria-hidden="true" />
      {name}
    </span>
  );
}

export function DemoTag() {
  return (
    <span className="tag tag-demo" title="Registro fictício, apenas para demonstração do portal">
      Demonstrativo
    </span>
  );
}

export function LevelTag({ level, withLabel = false }: { level: string | null | undefined; withLabel?: boolean }) {
  const l = level && LEVELS[level] ? level : "NC";
  const info = LEVELS[l];
  return (
    <span className="nowrap">
      <span className={`level level-${l}`} title={`${info.label} — estimativa, não é classificação oficial`}>
        {info.short}
      </span>
      {withLabel && (
        <span className="small">
          {" "}
          {info.label}
          {info.points ? ` (${info.points} pontos)` : ""}
        </span>
      )}
    </span>
  );
}

export function DaysLeft({ iso }: { iso: string | null | undefined }) {
  if (!iso) return <span className="muted">Prazo não informado</span>;
  const d = daysUntil(iso);
  return <span className={`days-left${d >= 0 && d <= 7 ? " urgent" : ""}`}>{describeDaysLeft(d)}</span>;
}

export function CallStatusTag({ status }: { status: string }) {
  const cls = status === "confirmada" ? "tag-ok" : status === "pendente_revisao" ? "tag-review" : "tag-closed";
  return <span className={`tag ${cls}`}>{CALL_STATUS[status] ?? status}</span>;
}

export function DateBlock({ date, iso }: { date?: Date; iso?: string }) {
  let day: number;
  let month: number;
  if (date) {
    const p = zonedParts(date);
    day = p.day;
    month = p.month;
  } else {
    const [, m, d] = iso!.split("-").map(Number);
    day = d;
    month = m;
  }
  return (
    <div className="date-block" aria-hidden="true">
      <span className="d">{day}</span>
      <span className="m">{MONTH_ABBR[month - 1]}</span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function Notice({ kind = "info", children }: { kind?: "info" | "warn" | "ok" | "error"; children: ReactNode }) {
  return <div className={`notice${kind === "info" ? "" : ` notice-${kind}`}`}>{children}</div>;
}

/** Valor ou "Não informado". */
export function V({ value, fallback = "Não informado" }: { value: ReactNode; fallback?: string }) {
  if (value == null || value === "" || (Array.isArray(value) && !value.length)) return <span className="muted">{fallback}</span>;
  return <>{value}</>;
}

export function Ext({ href, children, className }: { href: string | null | undefined; children?: ReactNode; className?: string }) {
  if (!href) return <span className="muted">Não informado</span>;
  return (
    <a href={href} className={className} rel="noopener noreferrer" target="_blank">
      {children ?? href}
      <span className="visually-hidden"> (abre em nova aba)</span>
    </a>
  );
}

export function DateText({ iso }: { iso: string | null | undefined }) {
  return iso ? <time dateTime={iso}>{formatDateIso(iso)}</time> : <span className="muted">Não informado</span>;
}

export function SectionHead({ title, id, more }: { title: string; id?: string; more?: { href: string; label: string } }) {
  return (
    <div className="section-head">
      <h2 id={id}>{title}</h2>
      {more && (
        <Link className="more" href={more.href}>
          {more.label}
        </Link>
      )}
    </div>
  );
}

export function Pagination({ page, pages, makeHref }: { page: number; pages: number; makeHref: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Paginação">
      {page > 1 && (
        <Link className="btn btn-quiet btn-small" href={makeHref(page - 1)}>
          Anterior
        </Link>
      )}
      <span className="small muted" style={{ alignSelf: "center" }}>
        Página {page} de {pages}
      </span>
      {page < pages && (
        <Link className="btn btn-quiet btn-small" href={makeHref(page + 1)}>
          Próxima
        </Link>
      )}
    </nav>
  );
}
