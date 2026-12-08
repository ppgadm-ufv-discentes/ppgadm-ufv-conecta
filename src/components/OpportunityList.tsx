import type { opportunities } from "@/db/schema";
import { OPPORTUNITY_KINDS } from "@/lib/catalog";
import { deadlineItem } from "@/lib/calendar/items";
import { formatDateTime } from "@/lib/dates";
import { AddToCalendar } from "./AddToCalendar";
import { DateText, DaysLeft, DemoTag, Ext } from "./ui";

type Opp = typeof opportunities.$inferSelect;

/** Lista de editais/oportunidades com âncora por item (#prefixo-id). */
export function OpportunityList({ rows, anchorPrefix, basePath, closed = false }: { rows: Opp[]; anchorPrefix: string; basePath: string; closed?: boolean }) {
  return (
    <ul className="item-list">
      {rows.map((o) => (
        <li key={o.id} id={`${anchorPrefix}-${o.id}`} className="anchor-target">
          <h3 className="item-title" style={{ fontSize: "1.08rem", margin: 0 }}>
            {o.officialUrl ? <Ext href={o.officialUrl}>{o.title}</Ext> : o.title} {o.isDemo && <DemoTag />}
          </h3>
          <p className="item-meta">
            <span>{OPPORTUNITY_KINDS[o.kind] ?? o.kind}</span>
            {o.funder && <span>{o.funder}</span>}
            {o.country && <span>{o.country}</span>}
            {o.openingDate && (
              <span>
                Abertura: <DateText iso={o.openingDate} />
              </span>
            )}
            <span>
              Prazo: <DateText iso={o.deadline} /> {!closed && o.deadline ? <>— <DaysLeft iso={o.deadline} /></> : null}
            </span>
          </p>
          {o.description && <p style={{ margin: "0.35rem 0" }}>{o.description}</p>}
          <p className="small muted" style={{ margin: "0.2rem 0" }}>
            Fonte: {o.officialUrl ? <Ext href={o.officialUrl}>página oficial</Ext> : "não informada"}
            {o.lastVerifiedAt ? ` — verificado em ${formatDateTime(o.lastVerifiedAt)}` : ""}
          </p>
          {!closed && o.deadline && (
            <AddToCalendar
              item={deadlineItem({
                uid: `edital-${o.id}`,
                title: `Prazo: ${o.title}`,
                category: anchorPrefix === "oportunidade" ? "internacionalizacao" : "editais",
                date: o.deadline,
                url: `${basePath}#${anchorPrefix}-${o.id}`,
                externalUrl: o.officialUrl,
                description: o.description,
                organizer: o.funder,
                isDemo: o.isDemo,
              })}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
