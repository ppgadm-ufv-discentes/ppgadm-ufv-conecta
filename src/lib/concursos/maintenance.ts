/**
 * Manutenção diária dos concursos:
 * - "encerrado": inscrições terminadas (a página continua visível, com o histórico);
 * - "arquivado": 60 dias após a última data conhecida (prova ou fim das inscrições);
 * - pendentes sem conferência cujas inscrições já terminaram são arquivados (nunca chegaram ao público).
 */
import { and, eq, inArray, isNotNull, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { concursos, history } from "@/db/schema";
import { addDaysIso, todayIso } from "@/lib/dates";

export async function maintainConcursos(runId: number | null) {
  const today = todayIso();
  const closed = await db
    .update(concursos)
    .set({ stage: "encerrado", updatedAt: new Date() })
    .where(and(eq(concursos.status, "publicado"), inArray(concursos.stage, ["edital_publicado"]), isNotNull(concursos.registrationEnd), lt(concursos.registrationEnd, today)))
    .returning({ id: concursos.id });
  for (const c of closed) await db.insert(history).values({ entity: "concurso", entityId: c.id, changeType: "status_alterado", oldValue: "edital_publicado" as never, newValue: "encerrado" as never, runId, note: "Inscrições encerradas" });

  const limit = addDaysIso(today, -60);
  const lastDate = sql`greatest(coalesce(${concursos.examDate}, ${concursos.registrationEnd}), coalesce(${concursos.registrationEnd}, ${concursos.examDate}))`;
  const archived = await db
    .update(concursos)
    // Já estava público: mantém a marca de aprovação, que o arquivo público exige
    .set({ status: "arquivado", approvedAt: sql`coalesce(${concursos.approvedAt}, now())`, updatedAt: new Date() })
    .where(and(eq(concursos.status, "publicado"), sql`${lastDate} is not null`, lt(lastDate, limit)))
    .returning({ id: concursos.id });
  for (const c of archived) await db.insert(history).values({ entity: "concurso", entityId: c.id, changeType: "arquivado", runId, note: "Arquivado 60 dias após a última data do edital" });

  await db
    .update(concursos)
    .set({ status: "arquivado", updatedAt: new Date() })
    .where(and(eq(concursos.status, "pendente_revisao"), isNotNull(concursos.registrationEnd), lt(concursos.registrationEnd, addDaysIso(today, -7)), ne(concursos.stage, "previsto")));
  return { closed: closed.length, archived: archived.length };
}
