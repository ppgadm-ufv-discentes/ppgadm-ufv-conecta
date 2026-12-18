/**
 * Exportação iCalendar (RFC 5545) — compatível com Google Agenda, Outlook e Apple Calendar.
 * Horários são gravados em UTC (sufixo Z); eventos de dia inteiro usam VALUE=DATE.
 */
import { toIsoDate } from "@/lib/dates";
import type { CalendarItem } from "./items";

function escapeText(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Dobra linhas em 75 octetos (UTF-8), como exige a RFC 5545. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // linhas de continuação começam com espaço
    if (currentBytes + b > limit) {
      parts.push(current);
      current = "";
      currentBytes = 0;
    }
    current += ch;
    currentBytes += b;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function utc(iso: string) {
  return iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function dateOnly(iso: string) {
  // instante UTC -> data civil em Brasília (AAAAMMDD)
  return toIsoDate(new Date(iso)).replace(/-/g, "");
}

export function buildIcs(items: CalendarItem[], opts: { name: string; siteUrl: string; alarmDays?: number[] }): string {
  const alarmDays = opts.alarmDays?.length ? opts.alarmDays : [3];
  const now = utc(new Date().toISOString());
  const host = (() => {
    try {
      return new URL(opts.siteUrl).hostname;
    } catch {
      return "ppgadm-conecta";
    }
  })();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PPGADM UFV Conecta//Calendario integrado//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.name)}`,
    "X-WR-TIMEZONE:America/Sao_Paulo",
  ];
  for (const it of items) {
    const url = opts.siteUrl.replace(/\/$/, "") + it.url;
    const desc = [
      it.description,
      it.isDemo ? "[DADO DEMONSTRATIVO]" : null,
      it.organizer ? `Organização: ${it.organizer}` : null,
      it.responsible ? `Responsável: ${it.responsible}` : null,
      it.modality ? `Modalidade: ${it.modality}` : null,
      it.externalUrl ? `Link oficial: ${it.externalUrl}` : null,
      it.registrationUrl && it.registrationUrl !== it.externalUrl ? `Inscrição/submissão: ${it.registrationUrl}` : null,
      `Mais informações: ${url}`,
    ]
      .filter(Boolean)
      .join("\n");
    lines.push("BEGIN:VEVENT", `UID:${it.uid}@${host}`, `DTSTAMP:${now}`);
    if (it.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(it.start)}`);
      const end = it.end ? dateOnly(it.end) : dateOnly(new Date(new Date(it.start).getTime() + 86_400_000).toISOString());
      lines.push(`DTEND;VALUE=DATE:${end}`);
    } else {
      lines.push(`DTSTART:${utc(it.start)}`);
      lines.push(`DTEND:${utc(it.end ?? new Date(new Date(it.start).getTime() + 3600_000).toISOString())}`);
    }
    lines.push(`SUMMARY:${escapeText(it.title)}`, `DESCRIPTION:${escapeText(desc)}`, `URL:${url}`, `CATEGORIES:${escapeText(it.category)}`);
    if (it.location) lines.push(`LOCATION:${escapeText(it.location)}`);
    if (it.isDeadline) for (const d of alarmDays) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(it.title)}`, d === 0 ? "TRIGGER:-PT9H" : `TRIGGER:-P${d}D`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Link "Adicionar ao Google Agenda". */
export function googleCalendarUrl(it: CalendarItem, siteUrl: string): string {
  const p = new URLSearchParams({ action: "TEMPLATE", text: it.title });
  if (it.allDay) {
    const start = dateOnly(it.start);
    const end = it.end ? dateOnly(it.end) : dateOnly(new Date(new Date(it.start).getTime() + 86_400_000).toISOString());
    p.set("dates", `${start}/${end}`);
  } else {
    p.set("dates", `${utc(it.start)}/${utc(it.end ?? new Date(new Date(it.start).getTime() + 3600_000).toISOString())}`);
  }
  const details = [it.description, it.externalUrl ? `Link oficial: ${it.externalUrl}` : null, `Mais informações: ${siteUrl.replace(/\/$/, "")}${it.url}`].filter(Boolean).join("\n");
  p.set("details", details.slice(0, 1500));
  if (it.location) p.set("location", it.location);
  p.set("ctz", "America/Sao_Paulo");
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
