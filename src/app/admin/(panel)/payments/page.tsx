import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, dayLong } from "@/lib/format";
import { liqpayEnabled, liqpaySandbox } from "@/lib/liqpay";

export default async function Payments() {
  await requireUser(["admin"]);
  const db = await getDb();
  const pays = await db.select({ x: s.payments, name: s.patients.fullName }).from(s.payments)
    .innerJoin(s.patients, eq(s.patients.id, s.payments.patientId)).orderBy(desc(s.payments.createdAt)).limit(200);
  const subs = await db.select({ o: s.orders, name: s.patients.fullName, paidUntil: s.patients.paidUntil }).from(s.orders)
    .innerJoin(s.patients, eq(s.patients.id, s.orders.patientId)).where(eq(s.orders.kind, "subscription")).orderBy(desc(s.orders.updatedAt)).limit(100);
  const activeSubs = subs.filter((r) => r.o.status === "subscribed");
  return (
    <>
      <h1>Оплати</h1>
      {!liqpayEnabled() && <div className="card">LiqPay не підключено. Додайте в Netlify змінні <code>LIQPAY_PUBLIC_KEY</code> і <code>LIQPAY_PRIVATE_KEY</code> (секрет) з кабінету LiqPay → Налаштування → API. Для перевірки без реальних грошей — ще <code>LIQPAY_SANDBOX=1</code>.</div>}
      {liqpaySandbox() && <div className="card" style={{ background: "#fff4c4" }}>Увімкнено тестовий режим LiqPay: гроші не списуються.</div>}
      <div className="card">
        <h2 style={{ fontSize: 18 }}>Активні підписки ({activeSubs.length})</h2>
        {activeSubs.length === 0 ? <p className="hint">Немає.</p> : (
          <div className="wrap"><table className="t"><thead><tr><th>Пацієнт</th><th>Сума</th><th>Оплачено до</th><th>Оформлено</th></tr></thead><tbody>
            {activeSubs.map((r) => <tr key={r.o.id}><td><Link href={`/admin/patients/${r.o.patientId}`}>{r.name}</Link></td><td>{r.o.amount} грн</td><td>{r.paidUntil ? dayLong(r.paidUntil) : "—"}</td><td>{dateTime(r.o.createdAt)}</td></tr>)}
          </tbody></table></div>
        )}
      </div>
      <div className="card">
        <h2 style={{ fontSize: 18 }}>Платежі</h2>
        {pays.length === 0 ? <p className="hint">Платежів ще не було.</p> : (
          <div className="wrap"><table className="t"><thead><tr><th>Дата</th><th>Пацієнт</th><th>Сума</th><th>Статус</th><th>Тип</th><th>LiqPay ID</th></tr></thead><tbody>
            {pays.map(({ x, name }) => <tr key={x.id}><td>{dateTime(x.createdAt)}</td><td><Link href={`/admin/patients/${x.patientId}`}>{name}</Link></td>
              <td>{x.amount} {x.currency}</td><td>{x.status}{x.sandbox ? " (тест)" : ""}</td><td>{x.orderId.includes("-sub-") ? "підписка" : "разово"}</td><td>{x.liqpayPaymentId}</td></tr>)}
          </tbody></table></div>
        )}
      </div>
    </>
  );
}
