/** Painel de concursos: importação, ações rápidas, edição com histórico e permissões. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, desc, eq } from "drizzle-orm";
import type { ReactElement } from "react";

const session = vi.hoisted(() => ({ user: { id: null as number | null, name: "Teste", email: "t@exemplo.br", role: "admin", commissionId: null as number | null }, audits: [] as string[] }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));
vi.mock("@/lib/auth/session", async () => {
  const { can } = await import("@/lib/auth/permissions");
  return {
    requireUser: async () => session.user,
    requirePermission: async (p: never) => {
      if (!can(session.user.role as never, p)) throw new Error("SEM_PERMISSAO");
      return session.user;
    },
    audit: async (_u: number, action: string) => void session.audits.push(action),
  };
});

import { closeDatabase, createDatabase, db, setDatabaseForTests } from "@/db";
import { runMigrations } from "@/db/migrate";
import { seedBase } from "@/db/seed";
import { concursos, history, sources } from "@/db/schema";
import { manageConcursoAction } from "@/app/admin/concursos-monitor/actions";
import { importConcursosAction } from "@/app/admin/concursos-monitor/importar/actions";
import ConcursosMonitorPage from "@/app/admin/concursos-monitor/page";
import { parsePositions, positionsToText } from "@/lib/admin/form-values";

const ORIGINAL = readFileSync("tests/fixtures/concursos-2026-12-19-original.json", "utf8");
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

beforeAll(async () => {
  setDatabaseForTests(createDatabase("pglite:memory"));
  await runMigrations();
  await seedBase(() => {});
});
afterAll(closeDatabase);

describe("painel de concursos", () => {
  it("analisa sem gravar e depois importa para conferência", async () => {
    const prev = await importConcursosAction(null, form({ texto: ORIGINAL, arquivo: "a.json", etapa: "previa" }));
    expect(prev).toMatchObject({ step: "previa", totals: { editais: 5, cargos: 12, vagasImediatas: 120 }, errors: [] });
    expect(await db.select().from(concursos)).toHaveLength(0);
    const done = await importConcursosAction(prev, form({ texto: ORIGINAL, arquivo: "a.json", etapa: "gravar" }));
    expect(done).toMatchObject({ step: "feito", result: { created: 5, positionsAdded: 12 } });
    expect((await db.select().from(concursos)).every((c) => c.status === "pendente_revisao")).toBe(true);
    const bad = await importConcursosAction(null, form({ texto: '{"editais":[{"instituicao":"X"}]}', etapa: "gravar" }));
    expect(bad).toMatchObject({ step: "erro" });
  });

  it("só publica o que foi conferido; destaca e arquiva com histórico", async () => {
    const [c] = await db.select().from(concursos).limit(1);
    const act = (operacao: string) => manageConcursoAction(form({ concursoId: String(c.id), operacao }));
    const now = async () => (await db.select().from(concursos).where(eq(concursos.id, c.id)))[0];
    await expect(act("publicar")).rejects.toThrow("erro=nao-conferido");
    expect((await now()).status).toBe("pendente_revisao");
    await db.update(concursos).set({ confirmedOfficial: true }).where(eq(concursos.id, c.id));
    await expect(act("publicar")).rejects.toThrow("ok=gerenciado");
    await expect(act("destacar")).rejects.toThrow("ok=gerenciado");
    expect(await now()).toMatchObject({ status: "publicado", featured: true });
    const html = renderToStaticMarkup((await ConcursosMonitorPage({ searchParams: Promise.resolve({}) })) as ReactElement);
    expect(html).toContain("Remover destaque");
    expect(html).toContain("UFOP — Concursos e processos seletivos");
    await expect(act("arquivar")).rejects.toThrow("ok=gerenciado");
    expect(await now()).toMatchObject({ status: "arquivado", featured: false });
    await expect(act("apagar")).rejects.toThrow("erro=operacao");
    const h = await db.select().from(history).where(and(eq(history.entity, "concurso"), eq(history.entityId, c.id))).orderBy(desc(history.id));
    expect(h.map((x) => x.changeType).slice(0, 3)).toEqual(["status_alterado", "editada", "publicada"]);
    expect(session.audits).toEqual(expect.arrayContaining(["importar", "publicar", "destacar", "arquivar"]));
  });

  it("perfil sem permissão não importa nem gerencia", async () => {
    session.user = { ...session.user, role: "comissao" };
    await expect(importConcursosAction(null, form({ texto: ORIGINAL, etapa: "gravar" }))).rejects.toThrow("SEM_PERMISSAO");
    await expect(manageConcursoAction(form({ concursoId: "1", operacao: "publicar" }))).rejects.toThrow("SEM_PERMISSAO");
    session.user = { ...session.user, role: "admin" };
  });

  it("a edição do cargo no formulário preserva código, reserva, taxa, local e observação", () => {
    const list = [{ title: "Analista", code: "07", vacancies: 0, reserve: true, reserveCount: 5, fee: 80.5, salaryBase: 3809.85, exclusiveDedication: false, location: "Viçosa/MG", note: "Linha 1\nlinha 2" }];
    expect(parsePositions(positionsToText(list)).list).toEqual([{ ...list[0], note: "Linha 1 linha 2" }]);
    expect(parsePositions("cargo: X\nreserva: talvez").error).toMatch(/sim ou nao/);
  });

  it("as fontes novas são cadastradas uma única vez", async () => {
    const urls = (await db.select().from(sources).where(eq(sources.target, "concursos"))).map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("https://concurso.ufop.br/");
    await runMigrations();
    expect(await db.select().from(sources).where(eq(sources.url, "https://concurso.ufop.br/"))).toHaveLength(1);
  });
});
