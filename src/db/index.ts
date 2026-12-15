import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { seed } from "./seed";

export type Db = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __poruchDb?: Promise<Db> };

/**
 * DATABASE_URL задано → справжній PostgreSQL (Supabase / Neon / Netlify DB).
 * Не задано → вбудований PGlite у .data/ для локальної розробки,
 * міграції й демо-дані застосовуються автоматично.
 */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { max: 5, prepare: false });
    return drizzle(client, { schema });
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await seed(db as unknown as Db);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!g.__poruchDb) g.__poruchDb = connect().catch((e) => { g.__poruchDb = undefined; throw e; });
  return g.__poruchDb;
}

export { schema };
