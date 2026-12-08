/**
 * Boletim: envio somente com serviço de e-mail configurado, apenas a inscritos confirmados
 * e sem duplicar o envio quando o agendador repete a chamada.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const sent: string[] = [];
let configured = false;
vi.mock("@/lib/newsletter/email", () => ({
  emailConfigured: () => configured,
  sendMail: async (m: { to: string }) => {
    sent.push(m.to);
  },
}));

import { eq } from "drizzle-orm";
import { closeDatabase, createDatabase, db, setDatabaseForTests } from "@/db";
import { runMigrations } from "@/db/migrate";
import { newsletterEditions, subscribers } from "@/db/schema";
import { generateAndSend } from "@/lib/newsletter/generate";

beforeAll(async () => {
  setDatabaseForTests(createDatabase("pglite:memory"));
  await runMigrations();
  const consentAt = new Date();
  await db.insert(subscribers).values([
    { email: "confirmada@exemplo.test", token: "t1", consentAt, confirmedAt: consentAt, frequency: "semanal" },
    { email: "pendente@exemplo.test", token: "t2", consentAt, frequency: "semanal" },
    { email: "cancelada@exemplo.test", token: "t3", consentAt, confirmedAt: consentAt, unsubscribedAt: consentAt, frequency: "semanal" },
    { email: "mensal@exemplo.test", token: "t4", consentAt, confirmedAt: consentAt, frequency: "mensal" },
  ]);
});

afterAll(async () => {
  await closeDatabase();
});

describe("boletim PPGADM em Agenda", () => {
  it("sem serviço de e-mail, apenas gera a edição e não envia", async () => {
    configured = false;
    const r = await generateAndSend("semanal", { send: true });
    expect(r.emailEnabled).toBe(false);
    expect(sent).toEqual([]);
    const [ed] = await db.select().from(newsletterEditions).where(eq(newsletterEditions.id, r.edition.id));
    expect(ed.status).toBe("envio_desativado");
  });

  it("chamada agendada repetida reaproveita a edição recente, sem criar outra", async () => {
    configured = true;
    const before = await db.select().from(newsletterEditions);
    const again = await generateAndSend("semanal", { send: true });
    expect(again.duplicate).toBe(true);
    expect(again.sent).toBe(0);
    expect(await db.select().from(newsletterEditions)).toHaveLength(before.length);
    expect(sent).toEqual([]);
  });

  it("envia só a inscritos confirmados da periodicidade e não repete o envio à mesma pessoa", async () => {
    configured = true;
    // "Enviar agora" no painel força uma nova edição.
    const first = await generateAndSend("semanal", { send: true, force: true });
    expect(first.sent).toBe(1);
    expect(sent).toEqual(["confirmada@exemplo.test"]);

    // Novo envio forçado no mesmo dia: quem já recebeu é pulado.
    const forcedAgain = await generateAndSend("semanal", { send: true, force: true });
    expect(forcedAgain.sent).toBe(0);
    expect(forcedAgain.skipped).toBe(1);
    expect(sent).toEqual(["confirmada@exemplo.test"]);

    // Passado o intervalo de proteção, o envio agendado volta a acontecer.
    const later = await generateAndSend("semanal", { send: true, now: new Date(Date.now() + 21 * 3600 * 1000) });
    expect(later.duplicate).toBeUndefined();
    expect(later.sent).toBe(1);
  });
});
