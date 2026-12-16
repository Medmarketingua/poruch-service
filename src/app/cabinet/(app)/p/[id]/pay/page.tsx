import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { canSeePatient, requireRelative } from "@/lib/family-auth";
import { liqpayEnabled, liqpaySandbox } from "@/lib/liqpay";
import { dateTime, dayLong } from "@/lib/format";
import { cancelSubscription } from "@/app/actions/pay";
import PayButton from "@/components/PayButton";

const ST: Record<string, string> = { success: "Оплачено", subscribed: "Оплачено (підписка)", sandbox: "Тест", failure: "Не пройшов", error: "Помилка", reversed: "Повернено" };

export default async function PayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const me = await requireRelative();
  const id = Number((await params).id);
  const sp = await searchParams;
  if (!Number.isInteger(id) || !(await canSeePatient(me.relativeId, id))) notFound();
  const db = await getDb();
  const [row] = await db.select({ p: s.patients, pkg: s.packages.name }).from(s.patients)
    .leftJoin(s.packages, eq(s.packages.id, s.patients.packageId)).where(eq(s.patients.id, id));
  const p = row.p;
  const [sub] = await db.select().from(s.orders)
    .where(and(eq(s.orders.patientId, id), eq(s.orders.kind, "subscription"), inArray(s.orders.status, ["subscribed"]))).limit(1);
  const pays = await db.select().from(s.payments).where(eq(s.payments.patientId, id)).orderBy(desc(s.payments.createdAt)).limit(24);
  const paid = p.paidUntil && p.paidUntil > new Date();
  return (
    <>
      <p style={{ margin: 0 }}><Link href={`/cabinet/p/${id}`}>← {p.fullName}</Link></p>
      <h1>Оплата</h1>
      <p className="sub">{row.pkg ? `Пакет «${row.pkg}»` : "Пакет ще не обрано"}{p.monthlyFee ? ` · ${p.monthlyFee.toLocaleString("uk-UA")} грн на місяць` : ""}</p>
      {sp.return && <div className="banner ok"><b>Дякуємо!</b><span>Платіж обробляється. Статус оновиться протягом кількох хвилин.</span></div>}
      {sp.cancelled && <div className="banner attention"><b>Підписку скасовано</b><span>Наступних списань не буде. Оплачений період діє до кінця.</span></div>}
      {sp.cancelError && <div className="banner alert"><b>Не вдалося скасувати</b><span>Напишіть нам у чат, ми скасуємо вручну.</span></div>}
      <div className="box">
        <h2>Стан</h2>
        <p style={{ margin: 0, fontSize: 18 }}>
          {paid ? <>Оплачено до <b>{dayLong(p.paidUntil!)}</b></> : p.paidUntil ? <>Оплата закінчилась {dayLong(p.paidUntil)}</> : "Оплат ще не було"}
          {sub ? " · діє щомісячна підписка" : ""}
        </p>
      </div>
      <div className="box">
        <h2>Оплатити</h2>
        {!liqpayEnabled() ? <p>Онлайн-оплата скоро з&apos;явиться. Поки що реквізити надасть служба в чаті.</p>
          : !p.monthlyFee ? <p>Сума ще не узгоджена з лікарем після первинного огляду. <Link href={`/cabinet/p/${id}/chat`}>Напишіть нам</Link>.</p>
          : (
            <div style={{ display: "grid", gap: 12 }}>
              {sub ? (
                <form action={cancelSubscription}><input type="hidden" name="patientId" value={id} />
                  <button className="btn ghost">Скасувати щомісячну підписку</button></form>
              ) : (
                <div><PayButton patientId={id} kind="subscription" primary>Оформити підписку: {p.monthlyFee.toLocaleString("uk-UA")} грн/міс</PayButton>
                  <p className="note">Списується автоматично раз на місяць. Скасувати можна тут у будь-який момент.</p></div>
              )}
              <div><PayButton patientId={id} kind="month">Оплатити один місяць</PayButton></div>
              <p className="note">Оплата через LiqPay (ПриватБанк). Приймаються картки Visa і Mastercard будь-якої країни, Apple Pay і Google Pay. Дані картки ми не бачимо і не зберігаємо.{liqpaySandbox() ? " ТЕСТОВИЙ РЕЖИМ: гроші не списуються." : ""}</p>
            </div>
          )}
      </div>
      {pays.length > 0 && (
        <div className="box"><h2>Історія платежів</h2>
          <ul className="vlist">{pays.map((x) => (
            <li key={x.id}><span style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", gap: 10 }}>
              <span>{dateTime(x.createdAt)}</span><b>{x.amount.toLocaleString("uk-UA")} {x.currency === "UAH" ? "грн" : x.currency}</b><span className="meta">{ST[x.status] ?? x.status}</span>
            </span></li>))}</ul>
        </div>
      )}
    </>
  );
}
