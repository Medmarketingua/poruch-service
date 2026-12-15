import "server-only";
import { getDb, schema as s } from "@/db";

export async function audit(userId: number | null, action: string, entity: string, entityId?: string | number, data?: unknown) {
  const db = await getDb();
  await db.insert(s.auditLog).values({
    userId, action, entity, entityId: entityId == null ? null : String(entityId), data: data ?? null,
  });
}
