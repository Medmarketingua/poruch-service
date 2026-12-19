"use server";
import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { requireUser, type Session } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { addDays, isDay, isHHMM, kyivDay, MISSED_REASONS } from "@/lib/format";
import { availability, frequency, generateTasks, getBase } from "@/lib/planning";
import { nearestNeighbor, schedule } from "@/lib/route";
import { notifyRoute } from "@/lib/notify";

const PLANNERS = ["admin", "doctor"] as const;

function go(path: string, q: Record<string, string>): never {
  const u = new URLSearchParams(q);
  redirect(`${path}${path.includes("?") ? "&" : "?"}${u}`);
}
const back = (fd: FormData, fallback = "/admin/plan") => {
  const b = String(fd.get("back") ?? "");
  return b.startsWith("/admin/") ? b : fallback;
};

/** Перераховує порядок і розрахунковий час маршруту; якщо маршрут уже опубліковано — шле зміну виконавцю. */
async function recalc(day: string, staffId: number, notifyChange = true) {
  const db = await getDb();
  const rows = await db.select({ t: s.visitTasks, lat: s.patients.lat, lng: s.patients.lng })
    .from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId), inArray(s.visitTasks.status, ["planned", "en_route", "on_site", "done"])))
    .orderBy(asc(s.visitTasks.seq), asc(s.visitTasks.id));
  const av = (await availability(day)).find((a) => a.id === staffId);
  const { rows: timed } = schedule(rows.map((r) => ({ ...r.t, lat: r.lat, lng: r.lng })), av?.from ?? "09:00", await getBase());
  const published = rows.some((r) => r.t.publishedAt);
  for (const [i, r] of rows.entries()) {
    const set: Partial<typeof s.visitTasks.$inferInsert> = { seq: i + 1, updatedAt: new Date() };
    if (r.t.status === "planned") set.plannedTime = timed[i].arrive;
    if (published && !r.t.publishedAt) set.publishedAt = new Date();
    await db.update(s.visitTasks).set(set).where(eq(s.visitTasks.id, r.t.id));
  }
  if (published && notifyChange && day >= kyivDay()) {
    const first = timed[0]?.arrive ?? null;
    after(() => notifyRoute(staffId, day, true, rows.length, first));
  }
}

/* ---------- Пул завдань (ФТ-12, ФТ-16) ---------- */

export async function runGenerate() {
  const me = await requireUser([...PLANNERS]);
  const n = await generateTasks(me.userId);
  await audit(me.userId, "generate", "visit_task", undefined, { created: n });
  go("/admin/plan", { msg: n ? `Створено завдань: ${n}` : "Нових завдань не потрібно — усе вже в пулі" });
}

const TaskSchema = z.object({
  patientId: z.coerce.number().int().positive("Оберіть пацієнта"),
  role: z.enum(["nurse", "doctor"]),
  dueBy: z.string().refine(isDay, "Вкажіть строк"),
  priority: z.enum(["normal", "high", "urgent"]),
  minutes: z.coerce.number().int().min(10, "Тривалість від 10 хв").max(480),
  windowFrom: z.string().refine((v) => v === "" || isHHMM(v), "Невірний час вікна"),
  windowTo: z.string().refine((v) => v === "" || isHHMM(v), "Невірний час вікна"),
  note: z.string().trim().max(500).default(""),
});

export async function addTask(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const p = TaskSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) go("/admin/plan", { error: p.error.issues[0].message });
  if (p.data.windowFrom && p.data.windowTo && p.data.windowFrom >= p.data.windowTo) go("/admin/plan", { error: "Вікно родини: початок має бути раніше за кінець" });
  const db = await getDb();
  const [r] = await db.insert(s.visitTasks).values({ ...p.data, source: "manual", createdBy: me.userId }).returning({ id: s.visitTasks.id });
  await audit(me.userId, "create", "visit_task", r.id, { patientId: p.data.patientId });
  go("/admin/plan", { saved: "1" });
}

/** Ставить завдання з пулу в маршрут виконавця на день. */
export async function assignTask(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const id = Number(fd.get("id")), staffId = Number(fd.get("staffId")), day = String(fd.get("day") ?? "");
  const to = back(fd);
  if (!isDay(day)) go(to, { error: "Вкажіть день" });
  if (!staffId) go(to, { error: "Оберіть виконавця" });
  if (day < kyivDay()) go(to, { error: "Не можна планувати на минулий день" });
  const db = await getDb();
  const [t] = await db.select().from(s.visitTasks).where(eq(s.visitTasks.id, id));
  if (!t || !["pool", "planned"].includes(t.status)) go(to, { error: "Завдання вже виконується або закрите" });
  const av = (await availability(day)).find((a) => a.id === staffId);
  if (!av) go(to, { error: "Виконавця не знайдено" });
  if (av.kind !== "shift") go(to, { error: `${av.name}: у цей день — ${av.kind === "vacation" ? "відпустка" : av.kind === "sick" ? "лікарняний" : "вихідний"}. Змініть календар або оберіть іншого.` });
  if (av.role !== t.role) go(to, { error: t.role === "doctor" ? "Це завдання для лікаря" : "Це завдання для медсестри" });
  const [{ m }] = await db.select({ m: max(s.visitTasks.seq) }).from(s.visitTasks).where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId)));
  const oldDay = t.day, oldStaff = t.staffId;
  await db.update(s.visitTasks).set({ status: "planned", day, staffId, seq: (m ?? 0) + 1, publishedAt: null, updatedAt: new Date() }).where(eq(s.visitTasks.id, id));
  if (oldDay && oldStaff && (oldDay !== day || oldStaff !== staffId)) await recalc(oldDay, oldStaff);
  await recalc(day, staffId);
  await audit(me.userId, "assign", "visit_task", id, { day, staffId });
  const f = (await frequency([t.patientId])).find((x) => x.role === t.role);
  go(to, f?.warn?.startsWith("понад") ? { saved: "1", warn: `Увага: ${f.warn} візитів, оплачених пакетом цього місяця.` } : { saved: "1" });
}

export async function unassignTask(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  const [t] = await db.select().from(s.visitTasks).where(eq(s.visitTasks.id, id));
  if (!t || t.status !== "planned") go(back(fd), { error: "Повернути в пул можна лише заплановане завдання" });
  await db.update(s.visitTasks).set({ status: "pool", day: null, staffId: null, plannedTime: null, publishedAt: null, seq: 0, updatedAt: new Date() }).where(eq(s.visitTasks.id, id));
  if (t.day && t.staffId) await recalc(t.day, t.staffId);
  await audit(me.userId, "unassign", "visit_task", id);
  go(back(fd), { saved: "1" });
}

export async function cancelTask(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  const [t] = await db.update(s.visitTasks).set({ status: "cancelled", reason: String(fd.get("reason") ?? "").slice(0, 300), updatedAt: new Date() })
    .where(and(eq(s.visitTasks.id, id), inArray(s.visitTasks.status, ["pool", "planned"]))).returning();
  if (t?.day && t.staffId) await recalc(t.day, t.staffId);
  await audit(me.userId, "cancel", "visit_task", id);
  go(back(fd), { saved: "1" });
}

/* ---------- Маршрут (ФТ-17, 18, 19) ---------- */

export type RouteResult = { ok?: true; error?: string };

/** Новий порядок після перетягування. */
export async function saveRouteOrder(day: string, staffId: number, ids: number[]): Promise<RouteResult> {
  await requireUser([...PLANNERS]);
  if (!isDay(day)) return { error: "Невірний день" };
  const db = await getDb();
  const rows = await db.select({ id: s.visitTasks.id }).from(s.visitTasks)
    .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId), inArray(s.visitTasks.id, ids.length ? ids : [-1])));
  if (rows.length !== ids.length) return { error: "Маршрут змінився, оновіть сторінку" };
  for (const [i, id] of ids.entries()) await db.update(s.visitTasks).set({ seq: i + 1 }).where(eq(s.visitTasks.id, id));
  await recalc(day, staffId);
  return { ok: true };
}

/** ФТ-18 (MVP): порядок «найближчий сусід» з урахуванням пріоритету й вікон родини. */
export async function autoOrder(fd: FormData) {
  await requireUser([...PLANNERS]);
  const day = String(fd.get("day")), staffId = Number(fd.get("staffId"));
  const db = await getDb();
  const rows = await db.select({ t: s.visitTasks, lat: s.patients.lat, lng: s.patients.lng })
    .from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId), eq(s.visitTasks.status, "planned")));
  const fixed = await db.select({ id: s.visitTasks.id }).from(s.visitTasks)
    .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId), inArray(s.visitTasks.status, ["en_route", "on_site", "done"])))
    .orderBy(asc(s.visitTasks.seq));
  const order = [...fixed.map((f) => f.id), ...nearestNeighbor(rows.map((r) => ({ ...r.t, lat: r.lat, lng: r.lng })), await getBase())];
  for (const [i, id] of order.entries()) await db.update(s.visitTasks).set({ seq: i + 1 }).where(eq(s.visitTasks.id, id));
  await recalc(day, staffId);
  go(`/admin/plan/day?day=${day}&staff=${staffId}`, { msg: "Порядок розраховано" });
}

/** Публікація маршруту в мобільну форму виконавця + Telegram (ФТ-19). */
export async function publishRoute(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const day = String(fd.get("day")), staffId = Number(fd.get("staffId"));
  const db = await getDb();
  const rows = await db.update(s.visitTasks).set({ publishedAt: new Date() })
    .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId), inArray(s.visitTasks.status, ["planned", "en_route", "on_site"])))
    .returning({ id: s.visitTasks.id, seq: s.visitTasks.seq, time: s.visitTasks.plannedTime });
  if (!rows.length) go(`/admin/plan/day?day=${day}&staff=${staffId}`, { error: "У маршруті немає візитів" });
  const first = rows.sort((a, b) => a.seq - b.seq)[0].time;
  after(() => notifyRoute(staffId, day, false, rows.length, first));
  await audit(me.userId, "publish", "route", `${day}:${staffId}`, { count: rows.length });
  go(`/admin/plan/day?day=${day}&staff=${staffId}`, { msg: "Маршрут опубліковано: виконавець бачить його в мобільній формі" });
}

/* ---------- Статуси дня (ФТ-21) ---------- */

async function canTouch(me: Session, t: { staffId: number | null }) {
  return me.role !== "nurse" || t.staffId === me.userId;
}

/** Медсестра в дорозі / на місці / візит не відбувся. */
export async function setTaskStatus(fd: FormData) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  const to = back(fd, "/admin/m");
  const db = await getDb();
  const [t] = await db.select().from(s.visitTasks).where(eq(s.visitTasks.id, id));
  if (!t || !(await canTouch(me, t))) go(to, { error: "Немає доступу до завдання" });
  const now = new Date();
  let set: Partial<typeof s.visitTasks.$inferInsert>;
  if (status === "en_route" && ["planned", "on_site"].includes(t.status)) set = { status: "en_route", enRouteAt: now };
  else if (status === "on_site" && ["planned", "en_route"].includes(t.status)) set = { status: "on_site", arrivedAt: now, enRouteAt: t.enRouteAt ?? now };
  else if (status === "missed" && ["planned", "en_route", "on_site"].includes(t.status)) {
    const reason = String(fd.get("reason") ?? "").trim();
    if (!MISSED_REASONS.includes(reason) && reason.length < 3) go(to, { error: "Вкажіть причину" });
    const other = String(fd.get("other") ?? "").trim().slice(0, 300);
    set = { status: "missed", reason: reason === "Інше" && other ? other : reason, doneAt: now };
  } else go(to, { error: "Цей крок зараз недоступний" });
  await db.update(s.visitTasks).set({ ...set, updatedAt: now }).where(eq(s.visitTasks.id, id));
  await audit(me.userId, "status", "visit_task", id, { status: set.status, reason: set.reason });
  go(to, { saved: "1" });
}

/** Перенос: на інший день того ж виконавця або назад у пул. */
export async function rescheduleTask(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const id = Number(fd.get("id")), day = String(fd.get("day") ?? "");
  const to = back(fd, "/admin/plan/monitor");
  const db = await getDb();
  const [t] = await db.select().from(s.visitTasks).where(eq(s.visitTasks.id, id));
  if (!t || !["planned", "en_route", "missed"].includes(t.status)) go(to, { error: "Перенести можна заплановане або той, що не відбувся" });
  const reset = { enRouteAt: null, arrivedAt: null, doneAt: null, publishedAt: null, plannedTime: null, updatedAt: new Date() };
  if (!day) {
    await db.update(s.visitTasks).set({ ...reset, status: "pool", day: null, staffId: null, seq: 0, priority: t.priority === "normal" ? "high" : t.priority }).where(eq(s.visitTasks.id, id));
  } else {
    if (!isDay(day) || day < kyivDay()) go(to, { error: "Оберіть сьогоднішній або майбутній день" });
    const av = (await availability(day)).find((a) => a.id === t.staffId);
    if (!av || av.kind !== "shift") go(to, { error: "У цей день виконавець не працює — поверніть завдання в пул і призначте іншого" });
    await db.update(s.visitTasks).set({ ...reset, status: "planned", day, seq: 999, reason: t.reason }).where(eq(s.visitTasks.id, id));
    await recalc(day, t.staffId!);
  }
  if (t.day && t.staffId && t.day !== day) await recalc(t.day, t.staffId);
  await audit(me.userId, "reschedule", "visit_task", id, { from: t.day, to: day || "pool" });
  go(to, { saved: "1" });
}

/** ФТ-22: одним діям — усі незавершені візити дня повертаються в пул (тривога, поломка авто). */
export async function returnDayToPool(fd: FormData) {
  const me = await requireUser([...PLANNERS]);
  const day = String(fd.get("day")), staffId = Number(fd.get("staffId") || 0);
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 200);
  const db = await getDb();
  const where = [eq(s.visitTasks.day, day), inArray(s.visitTasks.status, ["planned", "en_route"])];
  if (staffId) where.push(eq(s.visitTasks.staffId, staffId));
  const before = await db.selectDistinct({ staffId: s.visitTasks.staffId }).from(s.visitTasks).where(and(...where));
  const rows = await db.update(s.visitTasks)
    .set({ status: "pool", priority: "high", day: null, staffId: null, seq: 0, plannedTime: null, publishedAt: null, enRouteAt: null, note: sql`trim(${s.visitTasks.note} || ' ' || ${reason ? `Перенесено: ${reason}.` : ""})`, updatedAt: new Date() })
    .where(and(...where)).returning({ staffId: s.visitTasks.staffId });
  await audit(me.userId, "replan", "route", `${day}:${staffId || "all"}`, { count: rows.length, reason });
  for (const r of before) {
    if (!r.staffId) continue;
    await recalc(day, r.staffId);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.visitTasks)
      .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, r.staffId), inArray(s.visitTasks.status, ["planned", "en_route", "on_site"])));
    const sid = r.staffId;
    if (n === 0 && day >= kyivDay()) after(() => notifyRoute(sid, day, true, 0, null));
  }
  go(back(fd, `/admin/plan/monitor?day=${day}`), { msg: `Повернуто в пул: ${rows.length}` });
}

/* ---------- Календар (ФТ-15) ---------- */

const ShiftSchema = z.object({
  userId: z.coerce.number().int().positive(),
  day: z.string().refine(isDay, "Невірна дата"),
  until: z.string().default(""),
  kind: z.enum(["shift", "vacation", "sick", "off"]),
  from: z.string().refine(isHHMM, "Невірний час початку"),
  to: z.string().refine(isHHMM, "Невірний час кінця"),
  car: z.preprocess((v) => v === "on", z.boolean()),
  note: z.string().trim().max(200).default(""),
});

export async function saveShift(fd: FormData) {
  const me = await requireUser(["admin"]);
  const to = back(fd, "/admin/plan/calendar");
  const p = ShiftSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) go(to, { error: p.error.issues[0].message });
  const v = p.data;
  if (v.kind === "shift" && v.from >= v.to) go(to, { error: "Початок зміни має бути раніше за кінець" });
  const last = isDay(v.until) && v.until >= v.day ? v.until : v.day;
  if (addDays(v.day, 62) < last) go(to, { error: "Не більше двох місяців за раз" });
  const db = await getDb();
  let warnN = 0;
  for (let d = v.day; d <= last; d = addDays(d, 1)) {
    await db.insert(s.shifts).values({ userId: v.userId, day: d, kind: v.kind, from: v.from, to: v.to, car: v.car, note: v.note })
      .onConflictDoUpdate({ target: [s.shifts.userId, s.shifts.day], set: { kind: v.kind, from: v.from, to: v.to, car: v.car, note: v.note } });
    if (v.kind !== "shift") {
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.visitTasks)
        .where(and(eq(s.visitTasks.day, d), eq(s.visitTasks.staffId, v.userId), inArray(s.visitTasks.status, ["planned", "en_route"])));
      warnN += n;
    }
  }
  await audit(me.userId, "update", "shift", `${v.userId}:${v.day}..${last}`, { kind: v.kind });
  go(to, warnN ? { saved: "1", warn: `На ці дні вже заплановано візитів: ${warnN}. Перенесіть їх у моніторі дня або в маршруті.` } : { saved: "1" });
}
