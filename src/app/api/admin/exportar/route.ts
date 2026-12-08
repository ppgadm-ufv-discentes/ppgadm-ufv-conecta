import { NextResponse, type NextRequest } from "next/server";
import { getDataset } from "@/lib/admin/exports";
import { can } from "@/lib/auth/permissions";
import { audit, getCurrentUser } from "@/lib/auth/session";
import { exportAll, toCsv } from "@/lib/backup";
import { todayIso } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Download de dados pelo painel (exige sessão e permissão; nunca é cacheado). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });
  const key = req.nextUrl.searchParams.get("conjunto") ?? "";
  const format = req.nextUrl.searchParams.get("formato") === "json" ? "json" : "csv";
  const headers: Record<string, string> = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

  if (key === "backup") {
    if (!can(user.role, "users.manage")) return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });
    const data = await exportAll({ includeSecrets: false });
    await audit(user.id, "exportar_backup", "exportar", null);
    return new NextResponse(JSON.stringify(data), {
      headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="ppgadm-conecta-backup-${todayIso()}.json"` },
    });
  }

  const ds = getDataset(key);
  if (!ds) return NextResponse.json({ erro: "Conjunto desconhecido" }, { status: 404 });
  if (!can(user.role, ds.perm)) return NextResponse.json({ erro: "Sem permissão" }, { status: 403 });
  const rows = await ds.load();
  await audit(user.id, "exportar", "exportar", null, { conjunto: key, formato: format, linhas: rows.length });
  const name = `ppgadm-conecta-${key}-${todayIso()}.${format}`;
  if (format === "json") {
    return new NextResponse(JSON.stringify(rows, null, 2), { headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
  }
  return new NextResponse(toCsv(rows), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` } });
}
