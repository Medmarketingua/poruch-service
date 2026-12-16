import "server-only";
import { asc, eq, and } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

export async function staffByRole(role: "nurse" | "doctor") {
  const db = await getDb();
  return db.select({ id: s.users.id, name: s.users.name }).from(s.users)
    .where(and(eq(s.users.role, role), eq(s.users.active, true))).orderBy(asc(s.users.name));
}
