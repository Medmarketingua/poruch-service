import "server-only";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { dayLong, time } from "@/lib/format";
import { baseUrl, sendTg } from "./telegram";

/*
 * Сповіщення в Telegram. Свідомо короткі: без діагнозів, показників і тексту листування.
 * Подробиці родич і персонал читають на сайті після входу.
 */

/** Нова заявка: лише номер і посилання (в службовий чат TELEGRAM_CHAT_ID). */
export async function notifyNewLead(id: number) {
  const base = await baseUrl();
  await sendTg(process.env.TELEGRAM_CHAT_ID, `Нова заявка №${id}`, base ? { url: `${base}/admin/leads/${id}`, label: "Відкрити заявку" } : undefined);
}

async function relativesOf(patientId: number) {
  const db = await getDb();
  return db.select({ chatId: s.relatives.tgChatId, level: s.patientRelatives.accessLevel }).from(s.patientRelatives)
    .innerJoin(s.relatives, eq(s.relatives.id, s.patientRelatives.relativeId))
    .where(and(eq(s.patientRelatives.patientId, patientId), eq(s.relatives.active, true), isNotNull(s.relatives.tgChatId)));
}

const STATUS = { ok: "🟢 Усе добре", attention: "🟡 Потрібна увага", alert: "🔴 Тривога" } as const;

/** Опублікований звіт про візит → родичам. Надсилається один раз на звіт. */
export async function notifyVisitPublished(visitId: number) {
  const db = await getDb();
  const [v] = await db.update(s.visits).set({ notifiedAt: new Date() })
    .where(and(eq(s.visits.id, visitId), eq(s.visits.published, true), isNull(s.visits.notifiedAt)))
    .returning();
  if (!v) return;
  const rels = await relativesOf(v.patientId);
  if (!rels.length) return;
  const base = await baseUrl();
  const when = `${dayLong(v.startedAt)}, ${time(v.startedAt)}`;
  // Зміст сповіщення залежить від згоди пацієнта (ФТ-36): без неї — лише факт візиту.
  const detailed = [
    `Звіт про візит медсестри, ${when}`,
    STATUS[v.status],
    v.familyAction ? `Що потрібно від вас: ${v.familyAction}` : "Від вас нічого не потрібно.",
  ].join("\n");
  for (const r of rels) {
    const text = r.level === "visit" ? `Медсестра провела візит: ${when}.` : detailed;
    await sendTg(r.chatId, text, base ? { url: `${base}/cabinet/visits/${v.id}`, label: r.level === "visit" ? "Відкрити кабінет" : "Повний звіт" } : undefined);
  }
}

/** Лікар прокоментував опублікований звіт → родичам. */
export async function notifyDoctorComment(visitId: number) {
  const db = await getDb();
  const [v] = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
  if (!v?.published || !v.doctorComment) return;
  const rels = await relativesOf(v.patientId);
  const base = await baseUrl();
  for (const r of rels.filter((x) => x.level === "full")) await sendTg(r.chatId, `Лікар прокоментував звіт про візит (${dayLong(v.startedAt)}).`, base ? { url: `${base}/cabinet/visits/${v.id}`, label: "Прочитати" } : undefined);
}

const ROLE = { admin: "служби", doctor: "лікаря", nurse: "медсестри" } as const;

/** Відповідь персоналу в чаті → родичам. */
export async function notifyStaffMessage(patientId: number, staffName: string, role: keyof typeof ROLE) {
  const rels = await relativesOf(patientId);
  const base = await baseUrl();
  for (const r of rels) await sendTg(r.chatId, `Нове повідомлення від ${ROLE[role]} (${staffName}) у чаті служби «Поруч».`,
    base ? { url: `${base}/cabinet/p/${patientId}/chat`, label: "Відкрити чат" } : undefined);
}

/** Повідомлення родини → медсестрі й лікарю пацієнта; якщо ніхто не підключений — у службовий чат. */
export async function notifyFamilyMessage(patientId: number) {
  const db = await getDb();
  const [p] = await db.select({ nurseId: s.patients.nurseId, doctorId: s.patients.doctorId }).from(s.patients).where(eq(s.patients.id, patientId));
  if (!p) return;
  const ids = [p.nurseId, p.doctorId].filter((x): x is number => x != null);
  const staff = ids.length ? await db.select({ chatId: s.users.tgChatId }).from(s.users)
    .where(and(inArray(s.users.id, ids), eq(s.users.active, true), isNotNull(s.users.tgChatId))) : [];
  const base = await baseUrl();
  const link = base ? { url: `${base}/admin/patients/${patientId}/chat`, label: "Відкрити чат" } : undefined;
  const text = `Нове повідомлення від родини пацієнта №${patientId}.`;
  if (staff.length) for (const u of staff) await sendTg(u.chatId, text, link);
  else await sendTg(process.env.TELEGRAM_CHAT_ID, text, link);
}

/** Оплату зараховано → родичам. */
export async function notifyPaymentReceived(patientId: number, amount: number, until: Date) {
  const rels = await relativesOf(patientId);
  for (const r of rels) await sendTg(r.chatId, `Оплату ${amount} грн отримано. Обслуговування оплачено до ${dayLong(until)}. Дякуємо!`);
}

/** Маршрут опубліковано або змінено (ФТ-19) → медсестрі/лікарю. Без імен і адрес: подробиці в мобільній формі. */
export async function notifyRoute(staffId: number, day: string, changed: boolean, count: number, first: string | null) {
  const db = await getDb();
  const [u] = await db.select({ chatId: s.users.tgChatId }).from(s.users).where(eq(s.users.id, staffId));
  if (!u?.chatId) return;
  const base = await baseUrl();
  const d = new Intl.DateTimeFormat("uk-UA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T12:00:00Z`));
  const text = changed
    ? `Маршрут на ${d} змінено. Візитів: ${count}${first ? `, перший о ${first}` : ""}.`
    : `Ваш маршрут на ${d}: візитів ${count}${first ? `, перший о ${first}` : ""}.`;
  await sendTg(u.chatId, text, base ? { url: `${base}/admin/m`, label: "Відкрити маршрут" } : undefined);
}
