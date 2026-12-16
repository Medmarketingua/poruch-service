import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { addMonth, decode, isPaid, verify, type Callback } from "@/lib/liqpay";
import { notifyPaymentReceived } from "@/lib/notify";

export const dynamic = "force-dynamic";

/** server_url для LiqPay: підтвердження платежів і змін підписки. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const data = String(form?.get("data") ?? ""), signature = String(form?.get("signature") ?? "");
  if (!data || !signature || !verify(data, signature)) return new Response("bad signature", { status: 400 });
  const cb = decode<Callback>(data);
  const db = await getDb();
  const [order] = await db.select().from(s.orders).where(eq(s.orders.orderId, String(cb.order_id)));
  if (!order) return new Response("unknown order", { status: 404 });

  // Для підписки статус замовлення — це стан підписки; регулярні списання (action=regular) його не змінюють.
  const keepSub = order.kind === "subscription" && order.status !== "created" && !["subscribed", "unsubscribed"].includes(cb.status);
  if (!keepSub) await db.update(s.orders).set({ status: cb.status, updatedAt: new Date() }).where(eq(s.orders.id, order.id));
  if (!cb.payment_id) return Response.json({ ok: true });

  const amount = Number(cb.amount ?? 0);
  const [inserted] = await db.insert(s.payments).values({
    liqpayPaymentId: String(cb.payment_id), orderId: order.orderId, patientId: order.patientId,
    amount, currency: cb.currency ?? order.currency, status: cb.status, action: cb.action ?? "",
    sandbox: cb.status === "sandbox", raw: cb,
  }).onConflictDoNothing().returning({ id: s.payments.id });

  // Продовжуємо оплачений період лише один раз на платіж і лише якщо сума не менша за замовлену.
  if (inserted && isPaid(cb.status) && amount >= order.amount && cb.currency === order.currency) {
    const [p] = await db.select({ paidUntil: s.patients.paidUntil }).from(s.patients).where(eq(s.patients.id, order.patientId));
    const from = p?.paidUntil && p.paidUntil > new Date() ? p.paidUntil : new Date();
    const until = addMonth(from);
    await db.update(s.patients).set({ paidUntil: until }).where(eq(s.patients.id, order.patientId));
    await notifyPaymentReceived(order.patientId, amount, until);
  }
  return Response.json({ ok: true });
}
