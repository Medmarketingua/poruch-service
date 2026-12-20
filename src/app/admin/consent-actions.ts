"use server";
import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertPatientAccess } from "@/app/admin/care-actions";

export type ConsentState = { error?: string };

const Schema = z.object({
  patientId: z.coerce.number().int(),
  kind: z.enum(["pd", "intervention", "proxy", "family"]),
  relativeId: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().nullable()),
  level: z.preprocess((v) => (v === "" || v == null ? null : v), z.enum(["visit", "summary", "full"]).nullable()),
  givenBy: z.enum(["patient", "legal_rep"]),
  repName: z.string().trim().max(200).default(""),
  method: z.enum(["signature", "paper"]),
  signature: z.string().default(""),
  note: z.string().trim().max(1000).default(""),
});

/** Оформлення згоди (ФТ-08, ФТ-36). Медсестра — лише для своїх пацієнтів. */
export async function saveConsent(_prev: ConsentState, fd: FormData): Promise<ConsentState> {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const p = Schema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "Перевірте поля форми" };
  const v = p.data;
  await assertPatientAccess(me, v.patientId);
  if (v.kind === "family" && (!v.relativeId || !v.level)) return { error: "Оберіть родича й рівень доступу" };
  if (v.givenBy === "legal_rep" && (!v.repName || !v.note)) return { error: "Для законного представника вкажіть ПІБ і документ, що підтверджує повноваження" };
  if (v.method === "signature" && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v.signature)) return { error: "Потрібен підпис на екрані" };
  if (v.method === "signature" && v.signature.length > 300_000) return { error: "Підпис завеликий, очистіть і підпишіть ще раз" };
  if (v.method === "paper" && !v.note) return { error: "Вкажіть, де зберігається паперовий бланк (номер справи)" };
  const db = await getDb();
  if (v.kind === "family") {
    const [link] = await db.select().from(s.patientRelatives)
      .where(and(eq(s.patientRelatives.patientId, v.patientId), eq(s.patientRelatives.relativeId, v.relativeId!)));
    if (!link) return { error: "Цей родич не прив'язаний до пацієнта" };
  }
  // Нова згода того ж виду замінює попередню (для родича — попередню згоду щодо нього).
  const same = [eq(s.consents.patientId, v.patientId), eq(s.consents.kind, v.kind), isNull(s.consents.revokedAt)];
  if (v.kind === "family") same.push(eq(s.consents.relativeId, v.relativeId!));
  await db.update(s.consents).set({ revokedAt: new Date(), revokedBy: me.userId }).where(and(...same));
  const [c] = await db.insert(s.consents).values({
    patientId: v.patientId, kind: v.kind, relativeId: v.kind === "family" ? v.relativeId : null, level: v.kind === "family" ? v.level : null,
    givenBy: v.givenBy, repName: v.givenBy === "legal_rep" ? v.repName : "", method: v.method,
    signature: v.method === "signature" ? v.signature : null, note: v.note, recordedBy: me.userId,
  }).returning({ id: s.consents.id });
  if (v.kind === "family") {
    await db.update(s.patientRelatives).set({ accessLevel: v.level! })
      .where(and(eq(s.patientRelatives.patientId, v.patientId), eq(s.patientRelatives.relativeId, v.relativeId!)));
  }
  await audit(me.userId, "create", "consent", c.id, { patientId: v.patientId, kind: v.kind, level: v.level, relativeId: v.relativeId });
  redirect(`/admin/m/consent/${v.patientId}?saved=1`);
}

/** Відкликання згоди: доступ родича одразу звужується до «лише факт візиту». */
export async function revokeConsent(fd: FormData) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  const [c] = await db.select().from(s.consents).where(eq(s.consents.id, id));
  if (!c) redirect("/admin/patients");
  await assertPatientAccess(me, c.patientId);
  if (!c.revokedAt) {
    await db.update(s.consents).set({ revokedAt: new Date(), revokedBy: me.userId }).where(eq(s.consents.id, id));
    if (c.kind === "family" && c.relativeId) {
      await db.update(s.patientRelatives).set({ accessLevel: "visit" })
        .where(and(eq(s.patientRelatives.patientId, c.patientId), eq(s.patientRelatives.relativeId, c.relativeId)));
    }
    await audit(me.userId, "revoke", "consent", id, { patientId: c.patientId, kind: c.kind });
  }
  redirect(`/admin/m/consent/${c.patientId}?saved=1`);
}
