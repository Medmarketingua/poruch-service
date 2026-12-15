import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { seed } from "./seed";

export type Db = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __poruchDb?: Promise<Db> };

/**
 * NETLIFY_DB_URL / DATABASE_URL задано → справжній PostgreSQL. Міграції на Netlify
 * застосовує сам Netlify під час деплою (netlify/database/migrations), тут лише стартові дані.
 * Не задано → вбудований PGlite у .data/ для локальної розробки,
 * міграції й демо-дані застосовуються автоматично.
 */
async function connect(): Promise<Db> {
  // NETLIFY_DB_URL задає Netlify Database; DATABASE_URL — будь-який інший PostgreSQL.
  const url = process.env.NETLIFY_DB_URL || process.env.DATABASE_URL;
  if (url) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { max: 5, prepare: false });
    const db = drizzle({ client, schema }) as unknown as Db;
    await seed(db);
    return db;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "netlify", "database", "migrations") });
  await seed(db as unknown as Db);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!g.__poruchDb) g.__poruchDb = connect().catch((e) => { g.__poruchDb = undefined; throw e; });
  return g.__poruchDb;
}

export { schema };
