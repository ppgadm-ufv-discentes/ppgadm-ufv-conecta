/**
 * Utilitários de data no fuso de Brasília (America/Sao_Paulo).
 * Datas de prazo são strings ISO (AAAA-MM-DD) para evitar deslocamentos de fuso.
 */
import { TZDate } from "@date-fns/tz";

export const TIMEZONE = "America/Sao_Paulo";

const MONTHS_PT = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const WEEKDAYS_PT = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

export function monthNamePt(monthIndex0: number) {
  return MONTHS_PT[monthIndex0];
}

/** Partes de data/hora no fuso de Brasília. */
export function zonedParts(date: Date) {
  const z = new TZDate(date.getTime(), TIMEZONE);
  return {
    year: z.getFullYear(),
    month: z.getMonth() + 1,
    day: z.getDate(),
    hour: z.getHours(),
    minute: z.getMinutes(),
    weekday: z.getDay(),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Data ISO (AAAA-MM-DD) de hoje em Brasília. */
export function todayIso(now = new Date()): string {
  const p = zonedParts(now);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function toIsoDate(date: Date): string {
  const p = zonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function isIsoDate(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  // Datas inexistentes (31/02) são aceitas por Date e avançam para o mês seguinte: confere a ida e a volta
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Dias corridos entre hoje (Brasília) e a data ISO informada. Negativo = já passou. */
export function daysUntil(iso: string, now = new Date()): number {
  const a = Date.parse(todayIso(now) + "T00:00:00Z");
  const b = Date.parse(iso + "T00:00:00Z");
  return Math.round((b - a) / 86_400_000);
}

export function describeDaysLeft(days: number): string {
  if (days < 0) return "encerrado";
  if (days === 0) return "encerra hoje";
  if (days === 1) return "falta 1 dia";
  return `faltam ${days} dias`;
}

/** Converte "AAAA-MM-DDTHH:mm" (horário de Brasília, como em <input type=datetime-local>) para Date UTC. */
export function fromLocalInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(value.trim());
  if (!m) return null;
  const z = new TZDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0), 0, TIMEZONE);
  return new Date(z.getTime());
}

/** Formata Date para valor de <input type=datetime-local> em Brasília. */
export function toLocalInput(date: Date | null | undefined): string {
  if (!date) return "";
  const p = zonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

export function formatDateIso(iso: string | null | undefined, style: "long" | "short" = "short"): string {
  if (!iso) return "Não informado";
  const [y, m, d] = iso.split("-").map(Number);
  if (style === "long") return `${d} de ${MONTHS_PT[m - 1]} de ${y}`;
  return `${pad(d)}/${pad(m)}/${y}`;
}

export function formatDateTime(date: Date | null | undefined, opts: { weekday?: boolean; time?: boolean } = {}): string {
  if (!date) return "Não informado";
  const p = zonedParts(date);
  const base = `${pad(p.day)}/${pad(p.month)}/${p.year}`;
  const wd = opts.weekday ? `${WEEKDAYS_PT[p.weekday]}, ` : "";
  const time = opts.time === false ? "" : `, ${pad(p.hour)}h${pad(p.minute)}`;
  return `${wd}${base}${time}`;
}

export function formatTime(date: Date): string {
  const p = zonedParts(date);
  return `${pad(p.hour)}h${pad(p.minute)}`;
}

export function formatLongDate(date: Date): string {
  const p = zonedParts(date);
  return `${WEEKDAYS_PT[p.weekday]}, ${p.day} de ${MONTHS_PT[p.month - 1]} de ${p.year}`;
}

/** Início do dia (00:00 Brasília) de uma data ISO, em UTC. */
export function startOfDayUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(new TZDate(y, m - 1, d, 0, 0, 0, TIMEZONE).getTime());
}

export function relativeTimePt(date: Date, now = new Date()): string {
  const diffMin = Math.round((now.getTime() - date.getTime()) / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const h = Math.round(diffMin / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} dia${d > 1 ? "s" : ""}`;
}
