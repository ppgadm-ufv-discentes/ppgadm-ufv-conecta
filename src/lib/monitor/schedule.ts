/**
 * Agenda das buscas automáticas (configurável no painel, sem alterar código).
 * O agendador externo (GitHub Actions, cron do servidor ou cron-job.org) dispara a cada hora;
 * aqui se decide se há um horário pendente — o que torna as execuções idempotentes
 * e recupera horários perdidos (ex.: atraso do agendador).
 */
import { TZDate } from "@date-fns/tz";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { TIMEZONE } from "@/lib/dates";

export type MonitorSchedule = { enabled: boolean; hours: number[]; timezone: string };

export const DEFAULT_SCHEDULE: MonitorSchedule = { enabled: true, hours: [6, 12, 18], timezone: TIMEZONE };

export async function getSchedule(): Promise<MonitorSchedule> {
  const [row] = await db.select().from(settings).where(eq(settings.key, "monitor_schedule"));
  const v = (row?.value ?? {}) as Partial<MonitorSchedule>;
  const hours = Array.isArray(v.hours) ? v.hours.filter((h) => Number.isInteger(h) && h >= 0 && h <= 23) : DEFAULT_SCHEDULE.hours;
  return { enabled: v.enabled ?? true, hours: [...new Set(hours)].sort((a, b) => a - b), timezone: v.timezone || TIMEZONE };
}

export async function saveSchedule(s: MonitorSchedule, userId?: number) {
  await db
    .insert(settings)
    .values({ key: "monitor_schedule", value: s, updatedBy: userId ?? null })
    .onConflictDoUpdate({ target: settings.key, set: { value: s, updatedAt: new Date(), updatedBy: userId ?? null } });
}

/** Último horário programado já alcançado (hoje ou ontem), com identificador e instante UTC. */
export function currentSlot(now: Date, sched: MonitorSchedule): { slot: string; startsAt: Date } | null {
  if (!sched.hours.length) return null;
  const z = new TZDate(now.getTime(), sched.timezone);
  const candidates: { slot: string; startsAt: Date }[] = [];
  for (const dayOffset of [0, -1]) {
    for (const h of sched.hours) {
      const d = new TZDate(z.getFullYear(), z.getMonth(), z.getDate() + dayOffset, h, 0, 0, sched.timezone);
      if (d.getTime() <= now.getTime()) {
        const slot = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(h).padStart(2, "0")}`;
        candidates.push({ slot, startsAt: new Date(d.getTime()) });
      }
    }
  }
  candidates.sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
  return candidates[0] ?? null;
}

/** Próximos horários programados (para exibição no painel). */
export function nextSlots(now: Date, sched: MonitorSchedule, count = 3): Date[] {
  const z = new TZDate(now.getTime(), sched.timezone);
  const out: Date[] = [];
  for (let day = 0; day < 3 && out.length < count; day++) {
    for (const h of sched.hours) {
      const d = new TZDate(z.getFullYear(), z.getMonth(), z.getDate() + day, h, 0, 0, sched.timezone);
      if (d.getTime() > now.getTime()) out.push(new Date(d.getTime()));
      if (out.length >= count) break;
    }
  }
  return out;
}
