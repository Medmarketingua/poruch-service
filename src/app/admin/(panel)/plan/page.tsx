import Link from "next/link";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { addDays, dayShort, kyivDay, PRIORITIES, ROLES } from "@/lib/format";
import { availability, frequency, generateTasks } from "@/lib/planning";
import Flash from "@/components/admin/Flash";
import PlanTabs from "@/components/admin/PlanTabs";
import { addTask, assignTask, cancelTask, runGenerate } from "@/app/admin/plan-actions";

export default async function PlanPool({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor"]);
  // ФТ-12: завдання з планів догляду створюються автоматично при відкритті пулу (повторно не дублюються).
  await generateTasks(me.userId);
  const db = await getDb();
  const today = kyivDay(), tomorrow = addDays(today, 1);
  const nurse = alias(s.users, "nurse"), doctor = alias(s.users, "doctor");
  const pool = await db.select({
    t: s.visitTasks, name: s.patients.fullName, area: s.patients.area, lat: s.patients.lat,
    nurseId: s.patients.nurseId, doctorId: s.patients.doctorId, nurse: nurse.name, doctor: doctor.name,
  }).from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .leftJoin(nurse, eq(nurse.id, s.patients.nurseId)).leftJoin(doctor, eq(doctor.id, s.patients.doctorId))
    .where(eq(s.visitTasks.status, "pool")).orderBy(asc(s.visitTasks.dueBy), asc(s.visitTasks.id));
  const pr = { urgent: 0, high: 1, normal: 2 } as const;
  pool.sort((a, b) => (a.t.dueBy < b.t.dueBy ? -1 : a.t.dueBy > b.t.dueBy ? 1 : pr[a.t.priority] - pr[b.t.priority]));
  const staff = await db.select({ id: s.users.id, name: s.users.name, role: s.users.role }).from(s.users)
    .where(and(eq(s.users.active, true), inArray(s.users.role, ["nurse", "doctor"]))).orderBy(asc(s.users.name));
  const patients = await db.select({ id: s.patients.id, name: s.patients.fullName }).from(s.patients)
    .where(inArray(s.patients.status, ["active", "onboarding"])).orderBy(asc(s.patients.fullName));
  const freq = await frequency();
  const names = new Map(patients.map((p) => [p.id, p.name]));
  // Тиждень уперед: скільки візитів у маршрутах і хто працює.
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const planned = await db.select({ day: s.visitTasks.day, staffId: s.visitTasks.staffId }).from(s.visitTasks)
    .where(and(gte(s.visitTasks.day, today), lte(s.visitTasks.day, week[6]), inArray(s.visitTasks.status, ["planned", "en_route", "on_site", "done", "missed"])));
  const avs = await Promise.all(week.map((d) => availability(d)));
  const overdue = pool.filter((r) => r.t.dueBy < today).length;
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Планування візитів</h1>
        <form action={runGenerate}><button className="btn sm">↻ Сформувати з планів догляду</button></form></div>
      <PlanTabs cur="pool" />

      <div className="card">
        <h2 className="h2">Тиждень</h2>
        <div className="wrap"><table className="t week">
          <thead><tr><th>Виконавець</th>{week.map((d) => <th key={d}>{dayShort(d)}</th>)}</tr></thead>
          <tbody>{staff.map((u) => (
            <tr key={u.id}><td>{u.name}<div className="hint">{ROLES[u.role]}</div></td>
              {week.map((d, i) => {
                const av = avs[i].find((a) => a.id === u.id);
                const n = planned.filter((p) => p.day === d && p.staffId === u.id).length;
                return <td key={d} className={av?.kind !== "shift" ? "offday" : ""}>
                  {av?.kind === "shift" ? <Link href={`/admin/plan/day?day=${d}&staff=${u.id}`}>{n ? `${n} віз.` : "＋"}</Link> : <span className="off">{av?.kind === "vacation" ? "відпустка" : av?.kind === "sick" ? "лікарняний" : "вихідний"}</span>}
                </td>;
              })}</tr>))}</tbody>
        </table></div>
      </div>

      <div className="card">
        <h2 className="h2">Нерозподілені завдання · {pool.length}{overdue ? <span className="st rejected"> прострочено {overdue}</span> : null}</h2>
        <p className="hint">Завдання створюються з частоти візитів у пакеті пацієнта на 14 днів уперед зі строком «до дати». Призначте день і виконавця — завдання потрапить у його маршрут.</p>
        {pool.length === 0 ? <p className="off">Пул порожній. Завдання з’являться, коли в пацієнта статус «Обслуговується» і пакет із частотою візитів.</p> : (
          <div className="wrap"><table className="t">
            <thead><tr><th>Строк</th><th>Пацієнт</th><th>Хто</th><th>Пріоритет</th><th>Вікно родини</th><th>Призначити</th><th></th></tr></thead>
            <tbody>{pool.map((r) => {
              const cands = staff.filter((u) => u.role === r.t.role);
              const def = r.t.role === "doctor" ? r.doctorId : r.nurseId;
              return (
                <tr key={r.t.id} className={r.t.dueBy < today ? "overdue" : ""}>
                  <td><b>до {dayShort(r.t.dueBy)}</b><div className="hint">{r.t.source === "plan" ? "з плану" : "вручну"}</div></td>
                  <td><Link href={`/admin/patients/${r.t.patientId}`}>{r.name}</Link><div className="hint">{r.area}{r.lat == null && <span className="warn-t"> · немає точки на карті</span>}</div>{r.t.note && <div className="hint">📝 {r.t.note}</div>}</td>
                  <td>{ROLES[r.t.role]}<div className="hint">{r.t.minutes} хв</div></td>
                  <td><span className={`pri ${r.t.priority}`}>{PRIORITIES[r.t.priority]}</span></td>
                  <td>{r.t.windowFrom ? `${r.t.windowFrom}–${r.t.windowTo}` : <span className="off">будь-коли</span>}</td>
                  <td>
                    <form action={assignTask} className="inl">
                      <input type="hidden" name="id" value={r.t.id} />
                      <input type="date" name="day" min={today} defaultValue={r.t.dueBy <= today ? today : tomorrow} required />
                      <select name="staffId" defaultValue={def ?? cands[0]?.id ?? ""} required>
                        {cands.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                      <button className="btn blue sm">В маршрут</button>
                    </form>
                  </td>
                  <td><form action={cancelTask}><input type="hidden" name="id" value={r.t.id} /><button className="linkbtn" title="Скасувати завдання">✕</button></form></td>
                </tr>);
            })}</tbody>
          </table></div>
        )}
        <details className="add">
          <summary className="btn sm">+ Завдання вручну</summary>
          <form action={addTask} className="form" style={{ marginTop: 12 }}>
            <label>Пацієнт<select name="patientId" required defaultValue="">{[<option key="" value="" disabled>оберіть…</option>, ...patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)]}</select></label>
            <label>Хто<select name="role"><option value="nurse">Медсестра</option><option value="doctor">Лікар</option></select></label>
            <label>Виконати до<input type="date" name="dueBy" min={today} defaultValue={tomorrow} required /></label>
            <label>Пріоритет<select name="priority" defaultValue="normal">{Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Тривалість, хв<input type="number" name="minutes" min={10} max={480} defaultValue={45} /></label>
            <label>Вікно родини <span className="hint">порожньо — будь-коли</span><span className="inl"><input type="time" name="windowFrom" /> – <input type="time" name="windowTo" /></span></label>
            <label className="w">Примітка<input name="note" maxLength={500} placeholder="напр. забір крові натщесерце, ЕКГ" /></label>
            <div className="acts"><button className="btn blue">Додати в пул</button></div>
          </form>
        </details>
      </div>

      <div className="card">
        <h2 className="h2">Контроль частоти за пакетом · цей місяць</h2>
        {freq.length === 0 ? <p className="off">Немає пацієнтів зі статусом «Обслуговується» й пакетом.</p> : (
          <div className="wrap"><table className="t">
            <thead><tr><th>Пацієнт</th><th>Хто</th><th>Оплачено</th><th>Проведено</th><th>Заплановано</th><th></th></tr></thead>
            <tbody>{freq.sort((a, b) => Number(!!b.warn) - Number(!!a.warn)).map((f) => (
              <tr key={`${f.patientId}${f.role}`}>
                <td><Link href={`/admin/patients/${f.patientId}`}>{names.get(f.patientId)}</Link></td>
                <td>{ROLES[f.role]}</td><td>{f.paid}</td><td>{f.done}</td><td>{f.planned}</td>
                <td>{f.warn ? <span className="st new">⚠ {f.warn}</span> : <span className="st active">у межах пакета</span>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
