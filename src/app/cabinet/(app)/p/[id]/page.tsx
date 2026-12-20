import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema as s } from "@/db";
import { accessLevel, ACCESS_LEVELS, requireRelative } from "@/lib/family-auth";
import { audit } from "@/lib/audit";
import { dateTime, dayLong, time, VISIT_STATUSES } from "@/lib/format";
import BpChart from "@/components/BpChart";
import { familyUnread } from "@/lib/chat";

function diff(cur?: number | null, prev?: number | null, unit = "") {
  if (cur == null || prev == null || cur === prev) return null;
  const d = Math.round((cur - prev) * 10) / 10;
  return `${d > 0 ? "+" : ""}${String(d).replace(".", ",")}${unit} до минулого`;
}

export default async function PatientOverview({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRelative();
  const id = Number((await params).id);
  const level = Number.isInteger(id) ? await accessLevel(me.relativeId, id) : null;
  if (!level) notFound();
  const health = level !== "visit"; // самопочуття й показники
  const full = level === "full"; // діагнози, ліки, призначення
  await audit(null, "view", "patient", id, { relativeId: me.relativeId, level });
  const db = await getDb();
  const nurse = alias(s.users, "nurse"), doctor = alias(s.users, "doctor");
  const [row] = await db.select({ p: s.patients, pkg: s.packages.name, nurse: nurse.name, doctor: doctor.name })
    .from(s.patients).leftJoin(s.packages, eq(s.packages.id, s.patients.packageId))
    .leftJoin(nurse, eq(nurse.id, s.patients.nurseId)).leftJoin(doctor, eq(doctor.id, s.patients.doctorId))
    .where(eq(s.patients.id, id));
  const p = row.p;
  const visits = await db.select().from(s.visits)
    .where(and(eq(s.visits.patientId, id), eq(s.visits.published, true))).orderBy(desc(s.visits.startedAt)).limit(30);
  const last = visits[0], prev = visits[1];
  const bp = visits.filter((v) => v.bpSys && v.bpDia).slice(0, 12).reverse().map((v) => ({ at: v.startedAt, sys: v.bpSys!, dia: v.bpDia! }));
  const tm = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(p.bpTarget);
  const target = tm ? { sys: +tm[1], dia: +tm[2] } : null;
  const unread = (await familyUnread([id])).get(id) ?? 0;
  const next = last?.nextVisitAt && last.nextVisitAt > new Date() ? last.nextVisitAt : null;
  return (
    <>
      <h1>{p.fullName}</h1>
      <p className="sub">{[row.pkg && `Пакет «${row.pkg}»`, p.area].filter(Boolean).join(" · ")}</p>
      <Link className="chatlink" href={`/cabinet/p/${id}/chat`}>
        Написати медсестрі та лікарю{unread ? <span className="badge">{unread} нов.</span> : null}
      </Link>
      <Link className="chatlink pay" href={`/cabinet/p/${id}/pay`}>
        Оплата{p.paidUntil && p.paidUntil > new Date() ? <span className="ok">оплачено до {dayLong(p.paidUntil)}</span> : p.monthlyFee ? <span className="badge">потрібна оплата</span> : null}
      </Link>

      {level !== "full" && (
        <div className="box consent-note">
          <b>Ваш доступ: {ACCESS_LEVELS[level].toLowerCase()}.</b> Так вирішив пацієнт у згоді на передачу відомостей про здоров&apos;я.
          Щоб бачити більше, пацієнт може оформити нову згоду з медсестрою під час візиту.
        </div>
      )}

      {last ? (health ? (
        <div className={`banner ${last.status}`}>
          <b>{VISIT_STATUSES[last.status]}</b>
          <span>Останній візит: {dayLong(last.startedAt)}, {time(last.startedAt)}{last.endedAt ? `–${time(last.endedAt)}` : ""}</span>
          <span><b style={{ fontSize: 16 }}>Що потрібно від вас:</b> {last.familyAction || "нічого, усе під контролем."}</span>
          <Link href={`/cabinet/visits/${last.id}`} style={{ fontWeight: 700 }}>Відкрити звіт →</Link>
        </div>
      ) : (
        <div className="box"><h2>Останній візит</h2><p style={{ margin: 0, fontSize: 18 }}>{dayLong(last.startedAt)}, {time(last.startedAt)}{last.endedAt ? `–${time(last.endedAt)}` : ""}</p></div>
      )) : (
        <div className="box">Візитів ще не було. Інформація з&apos;явиться одразу після першого візиту.</div>
      )}

      {last && health && (
        <div className="box">
          <h2>Показники на останньому візиті</h2>
          <div className="vitals">
            {last.bpSys && last.bpDia ? <div>Тиск<strong>{last.bpSys}/{last.bpDia}</strong><span className="d">{diff(last.bpSys, prev?.bpSys) ?? (target ? `ціль до ${target.sys}/${target.dia}` : "")}</span></div> : null}
            {last.pulse ? <div>Пульс<strong>{last.pulse}</strong><span className="d">{diff(last.pulse, prev?.pulse)}</span></div> : null}
            {last.glucose != null ? <div>Цукор<strong>{String(last.glucose).replace(".", ",")}</strong><span className="d">{diff(last.glucose, prev?.glucose)}</span></div> : null}
            {last.spo2 ? <div>SpO₂<strong>{last.spo2}%</strong></div> : null}
            {last.temperature != null ? <div>Температура<strong>{String(last.temperature).replace(".", ",")}</strong></div> : null}
            {last.weight != null ? <div>Вага<strong>{String(last.weight).replace(".", ",")} кг</strong><span className="d">{diff(last.weight, prev?.weight, " кг")}</span></div> : null}
          </div>
        </div>
      )}

      <div className="two">
        <div className="box"><h2>Наступний візит</h2><p style={{ margin: 0, fontSize: 18 }}>{next ? `${dayLong(next)}, ${time(next)}` : "Дату узгоджує медсестра"}</p></div>
        <div className="box"><h2>Хто доглядає</h2><div className="people">
          <div><span>Медсестра</span>{row.nurse ?? "призначається"}</div>
          <div><span>Лікар служби</span>{row.doctor ?? "призначається"}</div>
        </div></div>
      </div>

      {health && <div className="box"><h2>Тиск за останні візити</h2><BpChart points={bp} target={target} /></div>}

      <div className="box">
        <h2>{health ? "Усі звіти" : "Усі візити"}</h2>
        {visits.length === 0 ? <p className="note">Поки порожньо.</p> : (
          <ul className="vlist">{visits.map((v) => (
            <li key={v.id}><Link href={`/cabinet/visits/${v.id}`}>
              <span>{health && <span className={`dot ${v.status}`} />}{dateTime(v.startedAt)}</span>
              <span className="meta">{!health ? "візит відбувся" : v.bpSys && v.bpDia ? `${v.bpSys}/${v.bpDia}` : VISIT_STATUSES[v.status]}</span>
            </Link></li>))}</ul>
        )}
      </div>

      {full && <div className="two">
        <div className="box"><h2>Ліки</h2><p className="pre">{p.medications || "Схему прийому лікар додасть після першого огляду."}</p></div>
        <div className="box"><h2>План догляду</h2><p className="pre">{p.carePlan || "План складає лікар після первинного огляду."}</p></div>
      </div>}
      <div className="e103">При загрозі життю телефонуйте 103. Ми не замінюємо швидку допомогу.</div>
    </>
  );
}
