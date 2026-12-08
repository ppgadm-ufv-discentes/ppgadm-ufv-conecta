import type { CalendarItem } from "@/lib/calendar/items";
import { googleCalendarUrl } from "@/lib/calendar/ics";
import { siteUrl } from "@/lib/site";

/** Botões "Adicionar ao Google Agenda" e "Baixar .ics" para um item do calendário. */
export function AddToCalendar({ item }: { item: CalendarItem }) {
  return (
    <div className="btn-row no-print">
      <a className="btn btn-secondary btn-small" href={googleCalendarUrl(item, siteUrl())} target="_blank" rel="noopener noreferrer">
        Adicionar ao Google Agenda<span className="visually-hidden"> (abre em nova aba)</span>
      </a>
      <a className="btn btn-quiet btn-small" href={`/api/calendario/ics?uid=${encodeURIComponent(item.uid)}`}>
        Baixar arquivo .ics
      </a>
    </div>
  );
}
