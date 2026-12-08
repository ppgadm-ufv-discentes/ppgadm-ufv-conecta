import { getCalendarItems, getCategories } from "@/lib/calendar/items";
import { buildMonthPdf } from "@/lib/calendar/pdf";
import { todayIso } from "@/lib/dates";
import { siteUrl } from "@/lib/site";

/** PDF do calendário mensal: /api/calendario/pdf?ano=2027&mes=3[&cat=defesas,cursos] */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const [ty, tm] = todayIso().split("-").map(Number);
  const year = Number(u.searchParams.get("ano") ?? ty);
  const month = Number(u.searchParams.get("mes") ?? tm);
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(month) || month < 1 || month > 12) {
    return new Response("Parâmetros inválidos", { status: 400 });
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cats = u.searchParams.get("cat")?.split(",").filter(Boolean);
  const [items, categories] = await Promise.all([
    getCalendarItems({ from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(last)}`, categories: cats, q: u.searchParams.get("q")?.slice(0, 100) ?? undefined }),
    getCategories(),
  ]);
  const bytes = await buildMonthPdf({ year, month, items, categories, siteUrl: siteUrl() });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="calendario-ppgadm-${year}-${pad(month)}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
