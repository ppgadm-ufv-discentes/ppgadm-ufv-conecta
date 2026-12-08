import { NextResponse } from "next/server";
import { getCalendarItems } from "@/lib/calendar/items";
import { isIsoDate } from "@/lib/dates";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get("de");
  const to = u.searchParams.get("ate");
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) return NextResponse.json({ erro: "Parâmetros 'de' e 'ate' devem ser datas AAAA-MM-DD" }, { status: 400 });
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 400) return NextResponse.json({ erro: "Intervalo máximo: 400 dias" }, { status: 400 });
  const cats = u.searchParams.get("cat")?.split(",").filter(Boolean);
  const items = await getCalendarItems({ from, to, categories: cats, q: u.searchParams.get("q")?.slice(0, 100) ?? undefined });
  return NextResponse.json(items, { headers: { "Cache-Control": "no-store" } });
}
