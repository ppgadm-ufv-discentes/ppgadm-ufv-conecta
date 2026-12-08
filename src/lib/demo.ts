/**
 * Remoção dos dados demonstrativos (registros com isDemo = true) e da conta de demonstração.
 * Usado pelo painel (Configurações) e pelo comando `npm run db:clear-demo`.
 */
import { eq, like } from "drizzle-orm";
import { db } from "@/db";
import { calls, commissions, congresses, defenses, documents, events, labs, news, opportunities, representatives, researchGroups, users } from "@/db/schema";

export const DEMO_EMAIL_DOMAIN = "@exemplo.test";

export async function clearDemoData(opts: { removeDemoUsers?: boolean } = {}) {
  const tables = { events, defenses, commissions, representatives, documents, news, researchGroups, labs, calls, congresses, opportunities };
  const counts: Record<string, number> = {};
  for (const [name, t] of Object.entries(tables)) {
    const rows = await db.delete(t).where(eq(t.isDemo, true)).returning({ id: t.id });
    counts[name] = rows.length;
  }
  if (opts.removeDemoUsers ?? true) {
    const rows = await db.delete(users).where(like(users.email, `%${DEMO_EMAIL_DOMAIN}`)).returning({ id: users.id });
    counts.users = rows.length;
  }
  return counts;
}
