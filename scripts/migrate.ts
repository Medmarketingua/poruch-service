// Для хостингу НЕ на Netlify: застосувати міграції та стартові дані до PostgreSQL з DATABASE_URL.
// На Netlify міграції застосовує деплой, цей скрипт там не запускати.
// Запуск: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run db:migrate
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { seed } from "../src/db/seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const client = postgres(url, { max: 1 });
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: "netlify/database/migrations" });
  await seed(db);
  await client.end();
  console.log("Migrations and seed done");
}
main().catch((e) => { console.error(e); process.exit(1); });
