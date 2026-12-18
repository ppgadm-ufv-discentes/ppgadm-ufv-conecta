/**
 * Conjuntos de dados exportáveis pelo painel (CSV ou JSON).
 * Conjuntos com dados pessoais exigem perfil de administrador.
 */
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { calls, concursos, congresses, defenses, events, journalClassifications, journals, opportunities, rulesets, subscribers, suggestions } from "@/db/schema";
import type { Permission } from "@/lib/auth/permissions";

export type Dataset = {
  key: string;
  label: string;
  description: string;
  perm: Permission;
  personal?: boolean;
  load: () => Promise<Record<string, unknown>[]>;
};

export const DATASETS: Dataset[] = [
  {
    key: "eventos",
    label: "Eventos e atividades",
    description: "Todas as atividades do calendário, inclusive rascunhos.",
    perm: "data.export",
    load: () => db.select().from(events).orderBy(asc(events.startsAt)),
  },
  {
    key: "defesas",
    label: "Defesas e qualificações",
    description: "Bancas cadastradas, com membros e situação.",
    perm: "data.export",
    load: () => db.select().from(defenses).orderBy(asc(defenses.startsAt)),
  },
  {
    key: "chamadas",
    label: "Chamadas de periódicos",
    description: "Todas as chamadas (confirmadas, em verificação, encerradas e descartadas), com evidências.",
    perm: "data.export",
    load: async () =>
      (await db.select({ c: calls, journal: journals.title }).from(calls).leftJoin(journals, eq(journals.id, calls.journalId)).orderBy(desc(calls.firstSeenAt))).map((r) => ({
        ...r.c,
        journalTitle: r.journal,
      })),
  },
  {
    key: "periodicos",
    label: "Periódicos e classificação estimada",
    description: "Periódicos cadastrados com o nível estimado pela regra em uso.",
    perm: "data.export",
    load: async () => {
      const [active] = await db.select().from(rulesets).where(eq(rulesets.active, true)).limit(1);
      const rows = await db.select().from(journals).orderBy(asc(journals.titleNormalized));
      const cls = active ? await db.select().from(journalClassifications).where(eq(journalClassifications.rulesetId, active.id)) : [];
      const byJ = new Map(cls.map((c) => [c.journalId, c]));
      return rows.map((j) => ({
        ...j,
        nivelEstimado: byJ.get(j.id)?.level ?? null,
        pontos: byJ.get(j.id)?.points ?? null,
        baseDecisiva: byJ.get(j.id)?.decisive ?? null,
        regra: active?.name ?? null,
      }));
    },
  },
  {
    key: "congressos",
    label: "Congressos",
    description: "Congressos monitorados, datas e situação da verificação.",
    perm: "data.export",
    load: () => db.select().from(congresses).orderBy(asc(congresses.name)),
  },
  {
    key: "oportunidades",
    label: "Editais e oportunidades",
    description: "Editais, bolsas e oportunidades de internacionalização.",
    perm: "data.export",
    load: () => db.select().from(opportunities).orderBy(desc(opportunities.id)),
  },
  {
    key: "concursos",
    label: "Concursos e carreiras",
    description: "Todos os concursos e seleções (inclusive pendentes e arquivados), com evidências e histórico de conferência.",
    perm: "data.export",
    load: () => db.select().from(concursos).orderBy(desc(concursos.id)),
  },
  {
    key: "sugestoes",
    label: "Sugestões recebidas",
    description: "Contém nome e e-mail de quem enviou (dados pessoais).",
    perm: "users.manage",
    personal: true,
    load: () => db.select().from(suggestions).orderBy(desc(suggestions.createdAt)),
  },
  {
    key: "inscritos",
    label: "Inscritos no boletim",
    description: "Contém e-mails e preferências (dados pessoais). Tokens de acesso não são exportados.",
    perm: "users.manage",
    personal: true,
    load: async () =>
      (await db.select().from(subscribers).orderBy(asc(subscribers.email))).map(({ token: _t, ...rest }) => rest),
  },
];

export function getDataset(key: string) {
  return DATASETS.find((d) => d.key === key) ?? null;
}
