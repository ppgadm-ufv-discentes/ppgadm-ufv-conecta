import type { documents } from "@/db/schema";
import { DOCUMENT_KINDS } from "@/lib/catalog";
import { DateText, DemoTag, Ext } from "./ui";

type Doc = typeof documents.$inferSelect;

export function DocumentList({ rows }: { rows: Doc[] }) {
  return (
    <ul className="item-list">
      {rows.map((d) => (
        <li key={d.id}>
          <p className="item-title">
            {d.url ? <Ext href={d.url}>{d.title}</Ext> : d.title} {d.isDemo && <DemoTag />}
          </p>
          <p className="item-meta">
            <span>{DOCUMENT_KINDS[d.kind] ?? d.kind}</span>
            {d.date && (
              <span>
                <DateText iso={d.date} />
              </span>
            )}
            {!d.url && <span className="muted">Arquivo ainda não disponível</span>}
          </p>
          {d.description && <p className="small" style={{ margin: "0.2rem 0 0" }}>{d.description}</p>}
        </li>
      ))}
    </ul>
  );
}
