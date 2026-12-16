"use server";
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema as s } from "@/db";
import { canSeePatient, requireRelative } from "@/lib/family-auth";
import { baseUrl } from "@/lib/telegram";
import { api, encode, liqpayEnabled, lpDate } from "@/lib/liqpay";

export type Checkout = { data?: string; signature?: string; error?: string };

/** Створює замовлення і повертає підписану форму для переходу на сторінку оплати LiqPay. */
export async function startPayment(patientId: number, kind: "subscription" | "month"): Promise<Checkout> {
  const me = await requireRelative();
  if (!liqpayEnabled()) return { error: "Онлайн-оплата ще не підключена" };
  if (!Number.isInteger(patientId) || !(await canSeePatient(me.relativeId, patientId))) return { error: "Немає доступу" };
  const db = await getDb();
  const [p] = await db.select({ fee: s.patients.monthlyFee }).from(s.patients).where(eq(s.patients.id, patientId));
  if (!p?.fee) return { error: "Сума ще не узгоджена. Напишіть нам у чат." };
  if (kind === "subscription") {
    const [active] = await db.select({ id: s.orders.id }).from(s.orders)
      .where(and(eq(s.orders.patientId, patientId), eq(s.orders.kind, "subscription"), eq(s.orders.status, "subscribed")));
    if (active) return { error: "Підписка вже діє" };
  }
  const orderId = `p${patientId}-${kind === "subscription" ? "sub" : "m"}-${randomBytes(6).toString("hex")}`;
  const description = kind === "subscription"
    ? `Щомісячна підписка на медичний патронаж «Поруч», пацієнт №${patientId}`
    : `Медичний патронаж «Поруч», 1 місяць, пацієнт №${patientId}`;
  await db.insert(s.orders).values({ orderId, patientId, relativeId: me.relativeId, kind, amount: p.fee, description });
  const base = await baseUrl();
  return encode({
    action: kind === "subscription" ? "subscribe" : "pay",
    amount: p.fee, currency: "UAH", description, order_id: orderId, language: "uk",
    result_url: `${base}/cabinet/p/${patientId}/pay?return=1`,
    server_url: `${base}/api/liqpay`,
    ...(kind === "subscription" ? { subscribe: "1", subscribe_date_start: lpDate(new Date()), subscribe_periodicity: "month" } : {}),
  });
}

export async function cancelSubscription(fd: FormData) {
  const me = await requireRelative();
  const patientId = Number(fd.get("patientId"));
  if (!(await canSeePatient(me.relativeId, patientId))) redirect("/cabinet");
  const db = await getDb();
  const subs = await db.select().from(s.orders)
    .where(and(eq(s.orders.patientId, patientId), eq(s.orders.kind, "subscription"), eq(s.orders.status, "subscribed")));
  let failed = false;
  for (const o of subs) {
    const r = await api<{ status?: string }>({ action: "unsubscribe", order_id: o.orderId });
    if (r?.status === "unsubscribed") await db.update(s.orders).set({ status: "unsubscribed", updatedAt: new Date() }).where(eq(s.orders.id, o.id));
    else failed = true;
  }
  redirect(`/cabinet/p/${patientId}/pay?${failed ? "cancelError=1" : "cancelled=1"}`);
}
