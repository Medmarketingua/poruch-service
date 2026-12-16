import "server-only";
import { and, asc, eq, isNull, isNotNull, sql, inArray } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { Session } from "./auth";

export type ChatMessage = {
  id: number; body: string; createdAt: string;
  mine: boolean; author: string; read: boolean;
};

/** Повна стрічка повідомлень пацієнта, відносно того, хто дивиться. */
export async function loadThread(patientId: number, viewer: { relativeId: number } | { staffId: number }): Promise<ChatMessage[]> {
  const db = await getDb();
  const rows = await db.select({
    m: s.messages, relName: s.relatives.name, staffName: s.users.name, staffRole: s.users.role,
  }).from(s.messages)
    .leftJoin(s.relatives, eq(s.relatives.id, s.messages.relativeId))
    .leftJoin(s.users, eq(s.users.id, s.messages.staffId))
    .where(eq(s.messages.patientId, patientId)).orderBy(asc(s.messages.createdAt), asc(s.messages.id)).limit(500);
  const roleUa = { admin: "служба", doctor: "лікар", nurse: "медсестра" } as const;
  return rows.map(({ m, relName, staffName, staffRole }) => {
    const isFamily = m.staffId == null;
    const mine = "relativeId" in viewer ? m.relativeId === viewer.relativeId : m.staffId === viewer.staffId;
    return {
      id: m.id, body: m.body, createdAt: m.createdAt.toISOString(), mine,
      author: isFamily ? (relName ?? "Родич") : `${staffName ?? "Служба"}${staffRole ? ` · ${roleUa[staffRole]}` : ""}`,
      read: isFamily ? m.readByStaffAt != null : m.readByFamilyAt != null,
    };
  });
}

/** Позначити прочитаними повідомлення іншої сторони. */
export async function markRead(patientId: number, side: "family" | "staff") {
  const db = await getDb();
  if (side === "family") {
    await db.update(s.messages).set({ readByFamilyAt: new Date() })
      .where(and(eq(s.messages.patientId, patientId), isNotNull(s.messages.staffId), isNull(s.messages.readByFamilyAt)));
  } else {
    await db.update(s.messages).set({ readByStaffAt: new Date() })
      .where(and(eq(s.messages.patientId, patientId), isNull(s.messages.staffId), isNull(s.messages.readByStaffAt)));
  }
}

/** Непрочитані повідомлення від родин: по пацієнтах, з урахуванням ролі (медсестра — лише свої). */
export async function staffUnread(me: Session) {
  const db = await getDb();
  const conds = [isNull(s.messages.staffId), isNull(s.messages.readByStaffAt)];
  if (me.role === "nurse") conds.push(eq(s.patients.nurseId, me.userId));
  return db.select({ patientId: s.messages.patientId, n: sql<number>`count(*)::int` }).from(s.messages)
    .innerJoin(s.patients, eq(s.patients.id, s.messages.patientId))
    .where(and(...conds)).groupBy(s.messages.patientId);
}

/** Непрочитані для родича: по його пацієнтах. */
export async function familyUnread(patientIds: number[]) {
  if (!patientIds.length) return new Map<number, number>();
  const db = await getDb();
  const rows = await db.select({ patientId: s.messages.patientId, n: sql<number>`count(*)::int` }).from(s.messages)
    .where(and(inArray(s.messages.patientId, patientIds), isNotNull(s.messages.staffId), isNull(s.messages.readByFamilyAt)))
    .groupBy(s.messages.patientId);
  return new Map(rows.map((r) => [r.patientId, r.n]));
}
