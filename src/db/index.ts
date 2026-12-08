/**
 * Conexão com o banco de dados.
 *
 * - Produção: PostgreSQL (Supabase, Neon, servidor da UFV...) via DATABASE_URL=postgres://...
 * - Desenvolvimento/testes: PGlite (PostgreSQL real compilado em WebAssembly), sem instalação.
 *   DATABASE_URL=pglite:./data/pglite  (persistente)  ou  pglite:memory (efêmero)
 *
 * Os dois drivers expõem a mesma API do Drizzle ORM; o restante do código não muda.
 */
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

type Holder = { db: Database; close: () => Promise<void>; kind: "pglite" | "postgres"; url: string };

declare global {
  // eslint-disable-next-line no-var
  var __ppgadmDb: Holder | undefined;
}

export function resolveDatabaseUrl(): string {
  return process.env.DATABASE_URL?.trim() || "pglite:./data/pglite";
}

function acquirePgliteLock(dir: string) {
  // PGlite permite apenas um processo por diretório. Evita corrupção quando o
  // servidor de desenvolvimento e um script rodam ao mesmo tempo.
  const lockFile = path.join(dir, "..", path.basename(dir) + ".lock");
  try {
    const existing = fs.readFileSync(lockFile, "utf8").trim();
    const pid = Number(existing);
    if (pid && pid !== process.pid) {
      let alive = false;
      try {
        process.kill(pid, 0);
        alive = true;
      } catch {
        alive = false;
      }
      if (alive) {
        throw new Error(
          `O banco local (${dir}) já está em uso pelo processo ${pid}. ` +
            "Pare o servidor de desenvolvimento antes de executar scripts, ou use o painel administrativo " +
            "(Monitoramento > Executar busca agora). Em produção use PostgreSQL (DATABASE_URL=postgres://...).",
        );
      }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  fs.writeFileSync(lockFile, String(process.pid));
  const release = () => {
    try {
      if (fs.readFileSync(lockFile, "utf8").trim() === String(process.pid)) fs.unlinkSync(lockFile);
    } catch {
      /* ignora */
    }
  };
  process.once("exit", release);
  return release;
}

/**
 * Parâmetros que só o libpq entende. O driver postgres.js repassaria esses nomes ao servidor como
 * configurações de sessão (e o servidor recusaria a conexão). O Neon, por exemplo, inclui
 * `channel_binding=require` na connection string padrão. A conexão continua criptografada por `sslmode`.
 */
const LIBPQ_ONLY_PARAMS = ["channel_binding", "gssencmode", "krbsrvname", "requirepeer", "passfile"];

export function normalizePostgresUrl(url: string): string {
  const q = url.indexOf("?");
  if (q < 0) return url;
  const params = new URLSearchParams(url.slice(q + 1));
  let changed = false;
  for (const name of LIBPQ_ONLY_PARAMS) {
    if (params.has(name)) {
      params.delete(name);
      changed = true;
    }
  }
  if (!changed) return url;
  const rest = params.toString();
  return rest ? `${url.slice(0, q)}?${rest}` : url.slice(0, q);
}

export function createDatabase(url = resolveDatabaseUrl()): Holder {
  if (url.startsWith("pglite:")) {
    const target = url.slice("pglite:".length);
    let client: PGlite;
    let release = () => {};
    if (target === "memory" || target === "") {
      client = new PGlite();
    } else {
      const dir = path.resolve(target);
      fs.mkdirSync(dir, { recursive: true });
      release = acquirePgliteLock(dir);
      client = new PGlite(dir);
    }
    const db = drizzlePglite(client, { schema }) as unknown as Database;
    return {
      db,
      kind: "pglite",
      url,
      close: async () => {
        await client.close();
        release();
      },
    };
  }
  const sqlClient = postgres(normalizePostgresUrl(url), {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    // Poolers em modo transação (Supabase :6543, Neon "-pooler", pgbouncer) não suportam prepared statements.
    // Detectado pelo endereço; DATABASE_PREPARE=false força a desativação em outros poolers.
    prepare: process.env.DATABASE_PREPARE ? process.env.DATABASE_PREPARE !== "false" : !url.includes("pooler"),
    idle_timeout: 20,
    connect_timeout: 20,
  });
  const db = drizzlePostgres(sqlClient, { schema });
  return { db, kind: "postgres", url, close: async () => sqlClient.end({ timeout: 5 }) };
}

function holder(): Holder {
  if (!globalThis.__ppgadmDb) globalThis.__ppgadmDb = createDatabase();
  return globalThis.__ppgadmDb;
}

/** Instância compartilhada do banco (servidor Next.js e scripts). */
export const db: Database = new Proxy({} as Database, {
  get(_target, prop) {
    const real = holder().db as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});

export function databaseKind() {
  return holder().kind;
}

/** Instância real (sem o Proxy) — usada pelos migradores do Drizzle. */
export function rawDatabase() {
  return holder().db;
}

export async function closeDatabase() {
  if (globalThis.__ppgadmDb) {
    await globalThis.__ppgadmDb.close();
    globalThis.__ppgadmDb = undefined;
  }
}

/** Permite que os testes injetem um banco próprio (PGlite em memória). */
export function setDatabaseForTests(h: Holder) {
  globalThis.__ppgadmDb = h;
}

export { schema };
