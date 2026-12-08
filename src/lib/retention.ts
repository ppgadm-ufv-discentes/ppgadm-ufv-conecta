/**
 * Retenção de dados pessoais (LGPD, art. 15 e 16): remove ou anonimiza dados que não são mais necessários.
 * Executada na manutenção de cada rodada do monitoramento. Prazos documentados em /privacidade.
 */
import { and, isNotNull, isNull, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts, monitorErrors, sessions, subscribers, suggestions } from "@/db/schema";

export const RETENTION = {
  loginAttemptsDays: 90,
  suggestionsDays: 365,
  unconfirmedSubscriberDays: 7,
  unsubscribedDays: 30,
  monitorErrorsDays: 180,
};

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);

export async function applyRetention() {
  const now = new Date();
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, daysAgo(RETENTION.loginAttemptsDays)));
  await db
    .update(suggestions)
    .set({ submitterName: "(removido)", submitterEmail: "removido@anonimizado.invalid", ipHash: null })
    .where(and(ne(suggestions.status, "pendente"), lt(suggestions.createdAt, daysAgo(RETENTION.suggestionsDays)), ne(suggestions.submitterEmail, "removido@anonimizado.invalid")));
  await db.delete(subscribers).where(and(isNull(subscribers.confirmedAt), lt(subscribers.createdAt, daysAgo(RETENTION.unconfirmedSubscriberDays))));
  await db.delete(subscribers).where(and(isNotNull(subscribers.unsubscribedAt), lt(subscribers.unsubscribedAt, daysAgo(RETENTION.unsubscribedDays))));
  await db.delete(monitorErrors).where(lt(monitorErrors.createdAt, daysAgo(RETENTION.monitorErrorsDays)));
}
