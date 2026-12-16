"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyFamilyMessage, notifyStaffMessage } from "@/lib/notify";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { canSeePatient, requireRelative } from "@/lib/family-auth";
import { assertPatientAccess } from "@/app/admin/care-actions";
import { markRead } from "@/lib/chat";

export type ChatState = { error?: string; sent?: number; draft?: string };

function clean(fd: FormData) {
  return String(fd.get("body") ?? "").replace(/\r\n/g, "\n").trim();
}

function check(body: string): string | null {
  if (!body) return "Напишіть повідомлення";
  if (body.length > 4000) return "Повідомлення задовге (до 4000 символів)";
  return null;
}

export async function sendFamilyMessage(prev: ChatState, fd: FormData): Promise<ChatState> {
  const me = await requireRelative();
  const patientId = Number(fd.get("patientId"));
  const body = clean(fd);
  if (!Number.isInteger(patientId) || !(await canSeePatient(me.relativeId, patientId))) return { error: "Немає доступу" };
  const err = check(body);
  if (err) return { error: err, draft: body };
  const db = await getDb();
  await db.insert(s.messages).values({ patientId, relativeId: me.relativeId, body });
  revalidatePath(`/cabinet/p/${patientId}/chat`);
  after(() => notifyFamilyMessage(patientId));
  return { sent: (prev.sent ?? 0) + 1 };
}

export async function sendStaffMessage(prev: ChatState, fd: FormData): Promise<ChatState> {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const patientId = Number(fd.get("patientId"));
  if (!Number.isInteger(patientId)) return { error: "Немає доступу" };
  await assertPatientAccess(me, patientId);
  const body = clean(fd);
  const err = check(body);
  if (err) return { error: err, draft: body };
  const db = await getDb();
  // Відповідь служби означає, що повідомлення родини прочитані.
  await markRead(patientId, "staff");
  await db.insert(s.messages).values({ patientId, staffId: me.userId, body });
  revalidatePath(`/admin/patients/${patientId}/chat`);
  after(() => notifyStaffMessage(patientId, me.name, me.role));
  return { sent: (prev.sent ?? 0) + 1 };
}
