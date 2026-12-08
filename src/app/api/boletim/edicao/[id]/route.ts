import { eq } from "drizzle-orm";
import { db } from "@/db";
import { newsletterEditions } from "@/db/schema";
import { can } from "@/lib/auth/permissions";
import { getCurrentUser } from "@/lib/auth/session";
import { PUBLIC_EDITION_STATUS } from "@/lib/newsletter/generate";

/** Versão web de uma edição do boletim (sem links pessoais de assinante). Prévias: só a equipe. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response("Edição não encontrada", { status: 404 });
  const [e] = await db.select().from(newsletterEditions).where(eq(newsletterEditions.id, id));
  if (!e) return new Response("Edição não encontrada", { status: 404 });
  const isPublic = PUBLIC_EDITION_STATUS.includes(e.status);
  if (!isPublic) {
    const user = await getCurrentUser();
    if (!user || !can(user.role, "newsletter.manage")) return new Response("Edição não encontrada", { status: 404 });
  }
  return new Response(e.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:",
      "X-Robots-Tag": "noindex",
      "Cache-Control": isPublic ? "public, max-age=300" : "no-store",
    },
  });
}
