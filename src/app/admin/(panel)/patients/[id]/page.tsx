import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, dayLong, dayShort, PATIENT_STATUSES, VISIT_STATUSES } from "@/lib/format";
import Flash from "@/components/admin/Flash";
import { ACCESS_LEVELS } from "@/lib/family-auth";
import { assertPatientAccess, linkRelative, unlinkRelative, updateRelativeAccess } from "@/app/admin/care-actions";

export default async function PatientCard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  await assertPatientAccess(me, id);
  const db = await getDb();
  const nurse = alias(s.users, "nurse"), doctor = alias(s.users, "doctor");
  const [row] = await db.select({ p: s.patients, pkg: s.packages.name, nurse: nurse.name, doctor: doctor.name })
    .from(s.patients).leftJoin(s.packages, eq(s.packages.id, s.patients.packageId))
    .leftJoin(nurse, eq(nurse.id, s.patients.nurseId)).leftJoin(doctor, eq(doctor.id, s.patients.doctorId))
    .where(eq(s.patients.id, id));
  if (!row) notFound();
  const p = row.p;
  const rels = await db.select({ r: s.relatives, relation: s.patientRelatives.relation, level: s.patientRelatives.accessLevel }).from(s.patientRelatives)
    .innerJoin(s.relatives, eq(s.relatives.id, s.patientRelatives.relativeId)).where(eq(s.patientRelatives.patientId, id));
  const visits = await db.select({ v: s.visits, who: s.users.name }).from(s.visits)
    .leftJoin(s.users, eq(s.users.id, s.visits.staffId)).where(eq(s.visits.patientId, id)).orderBy(desc(s.visits.startedAt)).limit(100);
  const [{ unread }] = await db.select({ unread: sql<number>`count(*)::int` }).from(s.messages)
    .where(and(eq(s.messages.patientId, id), isNull(s.messages.staffId), isNull(s.messages.readByStaffAt)));
  const isAdmin = me.role === "admin";
  const tasks = await db.select().from(s.visitTasks)
    .where(and(eq(s.visitTasks.patientId, id), inArray(s.visitTasks.status, ["pool", "planned", "en_route", "on_site"])))
    .orderBy(sql`coalesce(${s.visitTasks.day}, ${s.visitTasks.dueBy})`).limit(5);
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar">
        <h1>{p.fullName} <span className={`st ${p.status}`}>{PATIENT_STATUSES[p.status]}</span></h1>
        <div className="inline">
          <Link className="btn blue sm" href={`/admin/patients/${id}/visits/new`}>+ Звіт про візит</Link>
          <Link className="btn ghost sm" href={`/admin/m/consent/${id}`}>Згоди</Link>
          <Link className="btn ghost sm" href={`/admin/patients/${id}/chat`}>Чат з родиною{unread ? ` (${unread})` : ""}</Link>
          {me.role !== "nurse" && <Link className="btn ghost sm" href={`/admin/patients/${id}/edit`}>Редагувати</Link>}
        </div>
      </div>
      <div className="cols">
        <div className="card"><dl className="kv">
          <dt>Рік народження</dt><dd>{p.birthYear ?? "—"}</dd>
          <dt>Адреса</dt><dd>{[p.address, p.area].filter(Boolean).join(", ") || "—"}</dd>
          <dt>Телефон</dt><dd>{p.phone || "—"}</dd>
          <dt>Пакет</dt><dd>{row.pkg ?? "—"}</dd>
          {me.role !== "nurse" && <><dt>Оплата</dt><dd>{p.monthlyFee ? `${p.monthlyFee} грн/міс` : "сума не задана"} · {p.paidUntil ? `${p.paidUntil > new Date() ? "оплачено до" : "закінчилась"} ${dayLong(p.paidUntil)}` : "оплат не було"}</dd></>}
          <dt>Медсестра</dt><dd>{row.nurse ?? "не призначено"}</dd>
          <dt>Лікар</dt><dd>{row.doctor ?? "не призначено"}</dd>
          <dt>Цільовий тиск</dt><dd>{p.bpTarget || "—"}</dd>
          <dt>Вікно візиту</dt><dd>{p.windowFrom ? `${p.windowFrom}–${p.windowTo}` : "будь-коли"} · {p.visitMinutes} хв{p.lat == null && <span className="warn-t"> · немає точки на карті</span>}</dd>
          <dt>Найближчі візити</dt><dd>{tasks.length ? tasks.map((t) => `${t.day ? `${dayShort(t.day)}${t.plannedTime ? ` ${t.plannedTime}` : ""}` : `до ${dayShort(t.dueBy)} (у пулі)`} — ${t.role === "doctor" ? "лікар" : "медсестра"}`).join("\n") : "не заплановано"}{me.role !== "nurse" && <> · <Link href="/admin/plan">планування</Link></>}</dd>
        </dl></div>
        <div className="card"><dl className="kv">
          <dt>Діагнози</dt><dd>{p.diagnoses || "—"}</dd>
          <dt>Ліки</dt><dd>{p.medications || "—"}</dd>
          <dt>План догляду</dt><dd>{p.carePlan || "—"}</dd>
          {me.role !== "nurse" && <><dt>Службова нотатка</dt><dd>{p.internalNote || "—"}</dd></>}
        </dl></div>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 18 }}>Візити</h2>
        {visits.length === 0 ? <p className="hint">Звітів ще немає.</p> : (
          <div className="wrap"><table className="t">
            <thead><tr><th>Дата</th><th>Хто</th><th>Стан</th><th>Тиск / пульс</th><th>Лікар</th><th>Родичам</th></tr></thead>
            <tbody>{visits.map(({ v, who }) => (
              <tr key={v.id}>
                <td><Link href={`/admin/visits/${v.id}`}>{dateTime(v.startedAt)}</Link></td>
                <td>{who ?? "—"}</td>
                <td><span className={`st ${v.status}`}>{VISIT_STATUSES[v.status]}</span></td>
                <td>{v.bpSys && v.bpDia ? `${v.bpSys}/${v.bpDia}` : "—"}{v.pulse ? ` · ${v.pulse}` : ""}</td>
                <td>{v.doctorReviewedAt ? "переглянуто" : <span className="off">ні</span>}</td>
                <td>{v.published ? "так" : <span className="off">приховано</span>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>

      {me.role !== "nurse" && (
        <div className="card">
          <h2 style={{ fontSize: 18 }}>Родичі з доступом до кабінету</h2>
          {rels.length === 0 && <p className="hint">Ще нікого. Додайте родича, щоб він бачив звіти в кабінеті.</p>}
          <p className="hint">Що бачить родич, визначає згода пацієнта. Без згоди — лише факт і дату візиту. Оформити: кнопка «Згоди» вгорі.</p>
          {rels.length > 0 && <div className="wrap" style={{ marginBottom: 14 }}><table className="t"><tbody>
            {rels.map(({ r, relation, level }) => (
              <tr key={r.id} className={r.active ? "" : "off"}>
                <td>{r.name}<div className="hint">{[relation, r.country].filter(Boolean).join(" · ")}</div></td>
                <td>{r.email}<div className="hint">{r.phone}</div></td>
                <td className="hint">{r.lastLoginAt ? `заходив ${dateTime(r.lastLoginAt)}` : "ще не заходив"}</td>
                <td><Link href={`/admin/m/consent/${id}`}>{ACCESS_LEVELS[level]}</Link></td>
                {isAdmin && <td>
                  <form action={updateRelativeAccess} className="inline"><input type="hidden" name="patientId" value={id} /><input type="hidden" name="relativeId" value={r.id} />
                    <input name="password" type="password" placeholder="новий пароль" autoComplete="new-password" minLength={10} /><button className="btn ghost sm" name="op" value="password">Змінити пароль</button>
                    <button className="btn ghost sm" name="op" value="toggle" formNoValidate>{r.active ? "Вимкнути доступ" : "Увімкнути"}</button></form>
                  <form action={unlinkRelative} style={{ marginTop: 6 }}><input type="hidden" name="patientId" value={id} /><input type="hidden" name="relativeId" value={r.id} /><button className="btn danger sm">Відв&apos;язати</button></form>
                </td>}
              </tr>))}
          </tbody></table></div>}
          {isAdmin && (
            <form action={linkRelative} className="form">
              <input type="hidden" name="patientId" value={id} />
              <label>Ім&apos;я<input name="name" required /></label>
              <label>Email (логін)<input name="email" type="email" required /></label>
              <label>Ким доводиться<input name="relation" placeholder="донька" /></label>
              <label>Країна<input name="country" /></label>
              <label>Телефон / месенджер<input name="phone" /></label>
              <label>Пароль <span className="hint">для нового родича, ≥ 10 символів</span><input name="password" type="password" autoComplete="new-password" /></label>
              <div className="acts"><button className="btn blue sm">Додати родича</button><span className="hint">Якщо родич з таким email уже є, його просто буде прив&apos;язано.</span></div>
            </form>
          )}
        </div>
      )}
    </>
  );
}
