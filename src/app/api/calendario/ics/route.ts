import { buildIcs } from "@/lib/calendar/ics";
import { getCalendarItems } from "@/lib/calendar/items";
import { addDaysIso, todayIso } from "@/lib/dates";
import { siteUrl } from "@/lib/site";

/**
 * Calendário em formato iCalendar.
 *  /api/calendario/ics                 → todas as atividades (30 dias para trás, 1 ano à frente) — pode ser assinado
 *  /api/calendario/ics?cat=defesas     → filtrado por categoria(s)
 *  /api/calendario/ics?uid=evento-12   → uma única atividade
 *  &alarme=1,7                         → lembretes N dias antes dos prazos (padrão: 3; 0 = no próprio dia)
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const today = todayIso();
  const cats = u.searchParams.get("cat")?.split(",").filter(Boolean);
  const uid = u.searchParams.get("uid");
  let items = await getCalendarItems({ from: addDaysIso(today, -30), to: addDaysIso(today, 365), categories: cats, q: u.searchParams.get("q")?.slice(0, 100) ?? undefined });
  if (uid) items = items.filter((i) => i.uid === uid);
  const alarmDays = (u.searchParams.get("alarme") ?? "")
    .split(",")
    .map((x) => Number(x))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 60)
    .slice(0, 3);
  const body = buildIcs(items, { name: "PPGADM UFV Conecta", siteUrl: siteUrl(), alarmDays });
  const filename = uid ? `${uid}.ics` : "ppgadm-ufv-conecta.ics";
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `${uid ? "attachment" : "inline"}; filename="${filename}"`,
      "Cache-Control": "public, max-age=900",
    },
  });
}
