import "server-only";
import { and, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/data";
import { addDays, daysBetween, kyivDay, kyivInputToDate } from "@/lib/format";
import { DEFAULT_BASE, type Pt } from "@/lib/route";

export const OPEN: ("pool" | "planned" | "en_route" | "on_site")[] = ["pool", "planned", "en_route", "on_site"];
const HORIZON = 14;

export async function getBase(): Promise<Pt> {
  const v = (await getSettings()).plan_base ?? "";
  const m = /(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/.exec(v);
  return m ? { lat: +m[1], lng: +m[2] } : DEFAULT_BASE;
}

/** Інтервал між візитами за пакетом: 8 візитів на місяць → кожні 4 дні. */
export const interval = (perMonth: number) => Math.max(1, Math.round(30 / perMonth));

/**
 * ФТ-12: із плану догляду (частота пакета) створює нерозподілені завдання зі строком «до дати»
 * на 14 днів уперед. Повторний запуск нічого не дублює: відлік іде від останнього завдання або візиту.
 */
export async function generateTasks(userId: number | null = null) {
  const db = await getDb();
  const today = kyivDay();
  const pts = await db.select({
    id: s.patients.id, minutes: s.patients.visitMinutes, wf: s.patients.windowFrom, wt: s.patients.windowTo,
    nurse: s.packages.nurseVisitsPerMonth, doctor: s.packages.doctorVisitsPerMonth,
  }).from(s.patients).innerJoin(s.packages, eq(s.packages.id, s.patients.packageId)).where(eq(s.patients.status, "active"));
  if (!pts.length) return 0;
  const ids = pts.map((p) => p.id);
  const lastTask = await db.select({
    pid: s.visitTasks.patientId, role: s.visitTasks.role,
    d: sql<string>`max(coalesce(${s.visitTasks.day}, ${s.visitTasks.dueBy}))`,
  }).from(s.visitTasks)
    .where(and(inArray(s.visitTasks.patientId, ids), inArray(s.visitTasks.status, [...OPEN, "done"])))
    .groupBy(s.visitTasks.patientId, s.visitTasks.role);
  const lastVisit = await db.select({ pid: s.visits.patientId, role: s.users.role, at: sql<Date>`max(${s.visits.startedAt})` })
    .from(s.visits).innerJoin(s.users, eq(s.users.id, s.visits.staffId))
    .where(inArray(s.visits.patientId, ids)).groupBy(s.visits.patientId, s.users.role);
  const anchor = new Map<string, string>();
  const bump = (k: string, d: string) => { if (!anchor.has(k) || anchor.get(k)! < d) anchor.set(k, d); };
  for (const t of lastTask) bump(`${t.pid}:${t.role}`, t.d);
  for (const v of lastVisit) if (v.role !== "admin") bump(`${v.pid}:${v.role}`, kyivDay(new Date(v.at)));

  const rows: (typeof s.visitTasks.$inferInsert)[] = [];
  const until = addDays(today, HORIZON);
  for (const p of pts) {
    for (const role of ["nurse", "doctor"] as const) {
      const per = role === "nurse" ? p.nurse : p.doctor;
      if (!per || per <= 0) continue;
      const step = interval(per);
      const a = anchor.get(`${p.id}:${role}`);
      let due = a ? addDays(a, step) : addDays(today, 1);
      if (due < today) due = today; // прострочене — одним завданням на сьогодні
      while (due <= until) {
        rows.push({
          patientId: p.id, role, dueBy: due, source: "plan", createdBy: userId,
          minutes: role === "doctor" ? 60 : p.minutes, windowFrom: p.wf, windowTo: p.wt,
          priority: a && daysBetween(a, today) > step * 2 ? "high" : "normal",
        });
        due = addDays(due, step);
      }
    }
  }
  if (rows.length) await db.insert(s.visitTasks).values(rows);
  return rows.length;
}

export type Freq = { patientId: number; role: "nurse" | "doctor"; paid: number; done: number; planned: number; warn: string | null };

/** ФТ-12: контроль частоти візитів, оплаченої пакетом, за поточний місяць. */
export async function frequency(patientIds?: number[]): Promise<Freq[]> {
  const db = await getDb();
  const today = kyivDay();
  const m0 = `${today.slice(0, 7)}-01`;
  const m1 = addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7) + "-01";
  const dim = daysBetween(m0, m1);
  const where = [eq(s.patients.status, "active")];
  if (patientIds) where.push(inArray(s.patients.id, patientIds.length ? patientIds : [-1]));
  const pts = await db.select({ id: s.patients.id, createdAt: s.patients.createdAt, nurse: s.packages.nurseVisitsPerMonth, doctor: s.packages.doctorVisitsPerMonth })
    .from(s.patients).innerJoin(s.packages, eq(s.packages.id, s.patients.packageId)).where(and(...where));
  if (!pts.length) return [];
  const ids = pts.map((p) => p.id);
  const start = kyivInputToDate(`${m0}T00:00`)!, end = kyivInputToDate(`${m1}T00:00`)!;
  const done = await db.select({ pid: s.visits.patientId, role: s.users.role, n: sql<number>`count(*)::int` })
    .from(s.visits).innerJoin(s.users, eq(s.users.id, s.visits.staffId))
    .where(and(inArray(s.visits.patientId, ids), gte(s.visits.startedAt, start), lt(s.visits.startedAt, end)))
    .groupBy(s.visits.patientId, s.users.role);
  const planned = await db.select({ pid: s.visitTasks.patientId, role: s.visitTasks.role, n: sql<number>`count(*)::int` })
    .from(s.visitTasks)
    .where(and(inArray(s.visitTasks.patientId, ids), inArray(s.visitTasks.status, OPEN),
      sql`coalesce(${s.visitTasks.day}, ${s.visitTasks.dueBy}) >= ${today}`, sql`coalesce(${s.visitTasks.day}, ${s.visitTasks.dueBy}) < ${m1}`))
    .groupBy(s.visitTasks.patientId, s.visitTasks.role);
  const get = (arr: { pid: number; role: string; n: number }[], pid: number, role: string) => arr.find((r) => r.pid === pid && r.role === role)?.n ?? 0;
  const out: Freq[] = [];
  for (const p of pts) {
    for (const role of ["nurse", "doctor"] as const) {
      const paid = (role === "nurse" ? p.nurse : p.doctor) ?? 0;
      if (!paid) continue;
      const d = get(done, p.id, role), pl = get(planned, p.id, role);
      // Пацієнт, підключений посеред місяця, не «відстає» за дні до підключення.
      const since = kyivDay(p.createdAt) > m0 ? kyivDay(p.createdAt) : m0;
      const expected = Math.floor((paid * (daysBetween(since, today) + 1)) / dim);
      let warn: string | null = null;
      if (d + pl > paid) warn = `понад пакет: ${d + pl} із ${paid}`;
      else if (d < expected - 1) warn = `відставання: проведено ${d}, на цю дату очікується ${expected}`;
      out.push({ patientId: p.id, role, paid, done: d, planned: pl, warn });
    }
  }
  return out;
}

/** Хто з персоналу працює в цей день (ФТ-15). Без запису в календарі — робочий день 09:00–17:00 у будні. */
export async function availability(day: string) {
  const db = await getDb();
  const staff = await db.select({ id: s.users.id, name: s.users.name, role: s.users.role, tgChatId: s.users.tgChatId })
    .from(s.users).where(and(eq(s.users.active, true), ne(s.users.role, "admin"))).orderBy(s.users.name);
  const sh = await db.select().from(s.shifts).where(eq(s.shifts.day, day));
  const wd = new Date(`${day}T12:00:00Z`).getUTCDay();
  return staff.map((u) => {
    const r = sh.find((x) => x.userId === u.id);
    const kind = r?.kind ?? (wd === 0 || wd === 6 ? "off" : "shift");
    return { ...u, kind, from: r?.from ?? "09:00", to: r?.to ?? "17:00", car: r?.car ?? false, note: r?.note ?? "", explicit: !!r };
  });
}

/**
 * Звіт про візит закриває завдання: вказане явно, або сьогоднішнє в маршруті виконавця,
 * або найстаріше з пулу (візит провели без планування — частота пакета все одно рахується).
 */
export async function completeTask(staff: { userId: number; role: string }, patientId: number, visit: { id: number; startedAt: Date; endedAt: Date | null }, taskId?: number | null) {
  const db = await getDb();
  const day = kyivDay(visit.startedAt);
  const role = staff.role === "doctor" ? "doctor" : "nurse";
  let t: typeof s.visitTasks.$inferSelect | undefined;
  if (taskId) {
    [t] = await db.select().from(s.visitTasks).where(and(eq(s.visitTasks.id, taskId), eq(s.visitTasks.patientId, patientId), inArray(s.visitTasks.status, OPEN)));
    if (t && staff.role === "nurse" && t.staffId && t.staffId !== staff.userId) t = undefined;
  }
  if (!t) [t] = await db.select().from(s.visitTasks).where(and(eq(s.visitTasks.patientId, patientId), eq(s.visitTasks.day, day),
    eq(s.visitTasks.staffId, staff.userId), inArray(s.visitTasks.status, ["planned", "en_route", "on_site"]))).orderBy(s.visitTasks.seq).limit(1);
  if (!t) [t] = await db.select().from(s.visitTasks).where(and(eq(s.visitTasks.patientId, patientId), eq(s.visitTasks.role, role),
    eq(s.visitTasks.status, "pool"))).orderBy(s.visitTasks.dueBy).limit(1);
  if (!t) return null;
  await db.update(s.visitTasks).set({
    status: "done", visitId: visit.id, staffId: t.staffId ?? staff.userId, day: t.day ?? day,
    arrivedAt: t.arrivedAt ?? visit.startedAt, doneAt: visit.endedAt ?? new Date(), updatedAt: new Date(),
  }).where(eq(s.visitTasks.id, t.id));
  return t.id;
}
