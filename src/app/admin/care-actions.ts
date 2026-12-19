"use server";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyDoctorComment, notifyVisitPublished } from "@/lib/notify";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { requireUser, type Session } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { isHHMM, kyivInputToDate } from "@/lib/format";
import { completeTask } from "@/lib/planning";

function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`);
}
const optInt = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().nullable());
const optNum = z.preprocess((v) => (v === "" || v == null ? null : String(v).replace(",", ".")), z.coerce.number().nullable());
const txt = (max = 5000) => z.string().trim().max(max).default("");

/** Медсестра бачить лише своїх пацієнтів; лікар і адміністратор — усіх. */
export async function assertPatientAccess(me: Session, patientId: number) {
  const db = await getDb();
  const [p] = await db.select({ nurseId: s.patients.nurseId }).from(s.patients).where(eq(s.patients.id, patientId));
  if (!p) redirect("/admin/patients");
  if (me.role === "nurse" && p.nurseId !== me.userId) redirect("/admin?denied=1");
}

/* ---------- Пацієнти ---------- */

const PatientSchema = z.object({
  fullName: z.string().trim().min(3, "Вкажіть ПІБ пацієнта").max(200),
  birthYear: optInt.refine((v) => v == null || (v > 1900 && v <= new Date().getFullYear()), "Невірний рік народження"),
  address: txt(300), area: txt(100), phone: txt(50),
  packageId: optInt, nurseId: optInt, doctorId: optInt, leadId: optInt,
  status: z.enum(["onboarding", "active", "paused", "ended"]),
  diagnoses: txt(), medications: txt(), carePlan: txt(), bpTarget: txt(50), internalNote: txt(),
  monthlyFee: optInt.refine((v) => v == null || (v >= 0 && v <= 1_000_000), "Невірна сума"),
  lat: optNum.refine((v) => v == null || (v > 44 && v < 53), "Широта поза Україною"),
  lng: optNum.refine((v) => v == null || (v > 22 && v < 41), "Довгота поза Україною"),
  windowFrom: z.string().default("").refine((v) => v === "" || isHHMM(v), "Невірний час вікна"),
  windowTo: z.string().default("").refine((v) => v === "" || isHHMM(v), "Невірний час вікна"),
  visitMinutes: z.coerce.number().int().min(10, "Тривалість візиту від 10 хв").max(480).default(45),
  paidUntil: z.string().default("").transform((v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T21:59:59Z`) : null)),
});

export async function savePatient(fd: FormData) {
  const me = await requireUser(["admin", "doctor"]);
  const id = String(fd.get("id") ?? "new");
  const p = PatientSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) fail(`/admin/patients/${id}/edit`, p.error.issues[0].message);
  if ((p.data.lat == null) !== (p.data.lng == null)) fail(`/admin/patients/${id}/edit`, "Вкажіть обидві координати або жодної");
  if (p.data.windowFrom && p.data.windowTo && p.data.windowFrom >= p.data.windowTo) fail(`/admin/patients/${id}/edit`, "Вікно візиту: початок має бути раніше за кінець");
  const v = { ...p.data, updatedAt: new Date() };
  const db = await getDb();
  let pid = Number(id);
  if (id === "new") {
    const [r] = await db.insert(s.patients).values(v).returning({ id: s.patients.id });
    pid = r.id;
    if (v.leadId) await db.update(s.leads).set({ status: "contract", updatedAt: new Date() }).where(eq(s.leads.id, v.leadId));
    await audit(me.userId, "create", "patient", pid);
  } else {
    await db.update(s.patients).set(v).where(eq(s.patients.id, pid));
    await audit(me.userId, "update", "patient", pid);
  }
  redirect(`/admin/patients/${pid}?saved=1`);
}

/* ---------- Родичі ---------- */

const RelativeSchema = z.object({
  patientId: z.coerce.number().int(),
  name: z.string().trim().min(2, "Вкажіть ім'я родича"),
  email: z.email("Невірний email").transform((e) => e.toLowerCase()),
  phone: txt(60), country: txt(80), relation: txt(60),
  password: z.string().default(""),
});

/** Створює обліковий запис родича або прив'язує наявний (за email) до пацієнта. */
export async function linkRelative(fd: FormData) {
  const me = await requireUser(["admin"]);
  const p = RelativeSchema.safeParse(Object.fromEntries(fd));
  const back = `/admin/patients/${fd.get("patientId")}`;
  if (!p.success) fail(back, p.error.issues[0].message);
  const v = p.data;
  const db = await getDb();
  let [rel] = await db.select().from(s.relatives).where(eq(s.relatives.email, v.email));
  if (!rel) {
    if (v.password.length < 10) fail(back, "Для нового родича задайте пароль щонайменше 10 символів");
    [rel] = await db.insert(s.relatives).values({
      name: v.name, email: v.email, phone: v.phone, country: v.country, passwordHash: await bcrypt.hash(v.password, 10),
    }).returning();
    await audit(me.userId, "create", "relative", rel.id, { email: v.email });
  }
  await db.insert(s.patientRelatives).values({ patientId: v.patientId, relativeId: rel.id, relation: v.relation }).onConflictDoNothing();
  await audit(me.userId, "link", "relative", rel.id, { patientId: v.patientId });
  redirect(`${back}?saved=1`);
}

export async function unlinkRelative(fd: FormData) {
  const me = await requireUser(["admin"]);
  const patientId = Number(fd.get("patientId")), relativeId = Number(fd.get("relativeId"));
  const db = await getDb();
  await db.delete(s.patientRelatives).where(and(eq(s.patientRelatives.patientId, patientId), eq(s.patientRelatives.relativeId, relativeId)));
  await audit(me.userId, "unlink", "relative", relativeId, { patientId });
  redirect(`/admin/patients/${patientId}?saved=1`);
}

export async function updateRelativeAccess(fd: FormData) {
  const me = await requireUser(["admin"]);
  const patientId = Number(fd.get("patientId")), relativeId = Number(fd.get("relativeId"));
  const back = `/admin/patients/${patientId}`;
  const db = await getDb();
  const password = String(fd.get("password") ?? "");
  if (fd.get("op") === "toggle") {
    const [r] = await db.select({ active: s.relatives.active }).from(s.relatives).where(eq(s.relatives.id, relativeId));
    await db.update(s.relatives).set({ active: !r?.active }).where(eq(s.relatives.id, relativeId));
    await audit(me.userId, "toggle", "relative", relativeId);
  } else {
    if (password.length < 10) fail(back, "Пароль щонайменше 10 символів");
    await db.update(s.relatives).set({ passwordHash: await bcrypt.hash(password, 10) }).where(eq(s.relatives.id, relativeId));
    await audit(me.userId, "reset_password", "relative", relativeId);
  }
  redirect(`${back}?saved=1`);
}

/* ---------- Візити ---------- */

const VisitSchema = z.object({
  patientId: z.coerce.number().int(),
  startedAt: z.string().transform((v, ctx) => kyivInputToDate(v) ?? (ctx.addIssue({ code: "custom", message: "Вкажіть час початку візиту" }), z.NEVER)),
  endedAt: z.string().default("").transform((v) => kyivInputToDate(v)),
  nextVisitAt: z.string().default("").transform((v) => kyivInputToDate(v)),
  status: z.enum(["ok", "attention", "alert"]),
  bpSys: optInt, bpDia: optInt, pulse: optInt, spo2: optInt,
  glucose: optNum, temperature: optNum, weight: optNum,
  done: txt(), wellbeing: txt(), medsNote: txt(), familyAction: txt(),
  published: z.preprocess((v) => v === "on", z.boolean()),
});

export async function saveVisit(fd: FormData) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = String(fd.get("id") ?? "new");
  const patientId = Number(fd.get("patientId"));
  await assertPatientAccess(me, patientId);
  const back = id === "new" ? `/admin/patients/${patientId}/visits/new` : `/admin/visits/${id}`;
  const p = VisitSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) fail(back, p.error.issues[0].message);
  const v = p.data;
  if (v.endedAt && v.endedAt < v.startedAt) fail(back, "Кінець візиту раніше за початок");
  const db = await getDb();
  let vid = Number(id);
  if (id === "new") {
    const [r] = await db.insert(s.visits).values({ ...v, staffId: me.userId }).returning({ id: s.visits.id });
    vid = r.id;
    await audit(me.userId, "create", "visit", vid, { patientId, status: v.status });
    await completeTask(me, patientId, { id: vid, startedAt: v.startedAt, endedAt: v.endedAt });
  } else {
    const [old] = await db.select({ patientId: s.visits.patientId }).from(s.visits).where(eq(s.visits.id, vid));
    if (!old || old.patientId !== patientId) redirect("/admin/patients");
    await db.update(s.visits).set(v).where(eq(s.visits.id, vid));
    await audit(me.userId, "update", "visit", vid, { status: v.status });
  }
  if (v.published) after(() => notifyVisitPublished(vid));
  redirect(`/admin/visits/${vid}?saved=1`);
}

/** Звіт із мобільної форми: час початку з телефона, кінець — момент надсилання. Повертає результат, без редиректу. */
const MobileVisitSchema = VisitSchema.extend({
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().optional(),
  nextVisitAt: z.string().default("").transform((v) => kyivInputToDate(v)),
  published: z.boolean().default(true),
  taskId: z.coerce.number().int().optional().nullable(),
});

export type MobileVisitResult = { ok?: true; id?: number; error?: string };

export async function saveMobileVisit(data: Record<string, unknown>): Promise<MobileVisitResult> {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const p = MobileVisitSchema.safeParse(data);
  if (!p.success) return { error: p.error.issues[0].message };
  const v = { ...p.data, endedAt: p.data.endedAt ?? new Date() };
  if (v.startedAt > v.endedAt || v.endedAt.getTime() - v.startedAt.getTime() > 24 * 3600_000) return { error: "Перевірте час початку візиту" };
  await assertPatientAccess(me, v.patientId);
  const db = await getDb();
  const { taskId, ...vals } = v;
  const [r] = await db.insert(s.visits).values({ ...vals, staffId: me.userId }).returning({ id: s.visits.id });
  await audit(me.userId, "create", "visit", r.id, { patientId: v.patientId, status: v.status, via: "mobile" });
  await completeTask(me, v.patientId, { id: r.id, startedAt: v.startedAt, endedAt: v.endedAt }, taskId);
  if (v.published) after(() => notifyVisitPublished(r.id));
  return { ok: true, id: r.id };
}

export async function reviewVisit(fd: FormData) {
  const me = await requireUser(["admin", "doctor"]);
  const id = Number(fd.get("id"));
  const comment = String(fd.get("doctorComment") ?? "").trim().slice(0, 5000);
  const db = await getDb();
  await db.update(s.visits).set({ doctorComment: comment, doctorReviewedAt: new Date() }).where(eq(s.visits.id, id));
  await audit(me.userId, "review", "visit", id);
  if (comment) after(() => notifyDoctorComment(id));
  redirect(`/admin/visits/${id}?saved=1`);
}
