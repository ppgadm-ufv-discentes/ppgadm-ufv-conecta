import Link from "next/link";
import type { events } from "@/db/schema";
import { MODALITIES, TRAINING_TYPES } from "@/lib/catalog";
import { formatDateTime, formatTime } from "@/lib/dates";
import { DateBlock, DemoTag } from "./ui";

type EventRow = typeof events.$inferSelect;

/** Lista de eventos (sem cartões), com bloco de data à esquerda. */
export function EventList({ rows, showType = false }: { rows: EventRow[]; showType?: boolean }) {
  return (
    <ul className="item-list">
      {rows.map((e) => (
        <li key={e.id} className="agenda-item">
          <DateBlock date={e.startsAt} />
          <div>
            <p className="item-title">
              <Link href={`/calendario/evento/${e.slug}`}>{e.title}</Link> {e.isDemo && <DemoTag />}
            </p>
            <p className="item-meta">
              <span>
                <time dateTime={e.startsAt.toISOString()}>{formatDateTime(e.startsAt, { weekday: true, time: !e.allDay })}</time>
                {e.endsAt && !e.allDay ? ` às ${formatTime(e.endsAt)}` : ""}
              </span>
              {showType && e.trainingType && <span>{TRAINING_TYPES[e.trainingType] ?? e.trainingType}</span>}
              {e.modality && <span>{MODALITIES[e.modality] ?? e.modality}</span>}
              {e.location && <span>{e.location}</span>}
              {e.responsible && <span>{e.responsible}</span>}
              {e.workloadHours ? <span>{e.workloadHours} h</span> : null}
              {e.certification && <span>Certificado: {e.certification}</span>}
            </p>
            {e.registrationUrl && (
              <p className="small" style={{ margin: "0.2rem 0 0" }}>
                <a href={e.registrationUrl} rel="noopener noreferrer" target="_blank">
                  Inscrição<span className="visually-hidden"> para {e.title} (abre em nova aba)</span>
                </a>
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
