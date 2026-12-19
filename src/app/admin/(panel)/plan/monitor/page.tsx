import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { addDays, dayTitle, isDay, kyivDay, MISSED_REASONS, ROLES, TASK_STATUSES, time } from "@/lib/format";
import { toMin } from "@/lib/route";
import Flash from "@/components/admin/Flash";
import PlanTabs from "@/components/admin/PlanTabs";
import AutoRefresh from "@/components/admin/AutoRefresh";
import { rescheduleTask, returnDayToPool, setTaskStatus } from "@/app/admin/plan-actions";

const LATE_MIN = 15;

export default async function Monitor({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin", "doctor"]);
  const sp = await searchParams;
  const today = kyivDay();
  const day = isDay(sp.day) ? sp.day : today;
  const db = await getDb();
  const rows = await db.select({ t: s.visitTasks, name: s.patients.fullName, area: s.patients.area, phone: s.patients.phone, staff: s.users.name, role: s.users.role })
    .from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .innerJoin(s.users, eq(s.users.id, s.visitTasks.staffId))
    .where(and(eq(s.visitTasks.day, day), inArray(s.visitTasks.status, ["planned", "en_route", "on_site", "done", "missed"])))
    .orderBy(asc(s.users.name), asc(s.visitTasks.seq));
  const nowMin = day === today ? toMin(time(new Date())) : day < today ? 24 * 60 : -1;
  const lateBy = (t: (typeof rows)[number]["t"]) => {
    if (!t.plannedTime) return 0;
    const plan = toMin(t.plannedTime);
    if (t.arrivedAt) return Math.max(0, toMin(time(t.arrivedAt)) - plan);
    if (["planned", "en_route"].includes(t.status)) return Math.max(0, nowMin - plan);
    return 0;
  };
  const count = (st: string) => rows.filter((r) => r.t.status === st).length;
  const late = rows.filter((r) => lateBy(r.t) > LATE_MIN && ["planned", "en_route"].includes(r.t.status)).length;
  const groups = [...new Set(rows.map((r) => r.t.staffId!))];
  const back = `/admin/plan/monitor?day=${day}`;
  return (
    <>
      <AutoRefresh seconds={30} />
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Монітор дня · {dayTitle(day)}</h1>
        <div className="inl">
          <Link className="btn ghost sm" href={`/admin/plan/monitor?day=${addDays(day, -1)}`}>←</Link>
          <Link className="btn ghost sm" href="/admin/plan/monitor">Сьогодні</Link>
          <Link className="btn ghost sm" href={`/admin/plan/monitor?day=${addDays(day, 1)}`}>→</Link>
        </div></div>
      <PlanTabs cur="monitor" />
      <div className="stats">
        <div className="card">Заплановано<strong>{count("planned")}</strong></div>
        <div className="card">У дорозі<strong>{count("en_route")}</strong></div>
        <div className="card">На місці<strong>{count("on_site")}</strong></div>
        <div className="card">Завершено<strong>{count("done")}</strong></div>
        <div className="card">Не відбулися<strong>{count("missed")}</strong></div>
        <div className={`card ${late ? "latecard" : ""}`}>Запізнюються<strong>{late}</strong></div>
      </div>
      {rows.length === 0 && <div className="card">На цей день візитів у маршрутах немає. <Link href={`/admin/plan/day?day=${day}`}>Скласти маршрут</Link></div>}
      {groups.map((sid) => {
        const list = rows.filter((r) => r.t.staffId === sid);
        const open = list.filter((r) => ["planned", "en_route"].includes(r.t.status)).length;
        return (
          <div className="card" key={sid}>
            <div className="bar" style={{ marginBottom: 10 }}>
              <h2 className="h2" style={{ margin: 0 }}>{list[0].staff} <span className="hint">· {ROLES[list[0].role]} · {list.filter((r) => r.t.publishedAt).length ? "маршрут опубліковано" : "маршрут не опубліковано"}</span></h2>
              <div className="inl">
                <Link className="btn ghost sm" href={`/admin/plan/day?day=${day}&staff=${sid}`}>Маршрут</Link>
                {open > 0 && day >= today && (
                  <details className="pop">
                    <summary className="btn danger sm">Повернути незавершені в пул</summary>
                    <form action={returnDayToPool} className="popf">
                      <input type="hidden" name="day" value={day} /><input type="hidden" name="staffId" value={sid} /><input type="hidden" name="back" value={back} />
                      <p className="hint">{open} візит(и) повернуться в пул з високим пріоритетом. Виконавець отримає сповіщення.</p>
                      <select name="reason" defaultValue="Повітряна тривога">{["Повітряна тривога", "Поломка авто / транспорт", "Захворіла медсестра", "Інше"].map((r) => <option key={r}>{r}</option>)}</select>
                      <button className="btn danger sm">Повернути</button>
                    </form>
                  </details>
                )}
              </div>
            </div>
            <div className="wrap"><table className="t">
              <thead><tr><th>#</th><th>План</th><th>Пацієнт</th><th>Статус</th><th>Факт</th><th>Дії</th></tr></thead>
              <tbody>{list.map(({ t, name, area, phone }) => {
                const lb = lateBy(t);
                return (
                  <tr key={t.id} className={lb > LATE_MIN && ["planned", "en_route"].includes(t.status) ? "laterow" : ""}>
                    <td>{t.seq}</td>
                    <td><b>{t.plannedTime ?? "—"}</b>{t.windowFrom && <div className="hint">вікно {t.windowFrom}–{t.windowTo}</div>}</td>
                    <td><Link href={`/admin/patients/${t.patientId}`}>{name}</Link><div className="hint">{[area, phone].filter(Boolean).join(" · ")}</div></td>
                    <td><span className={`ts ${t.status}`}>{TASK_STATUSES[t.status]}</span>
                      {lb > LATE_MIN && <div className="warn-t">{t.arrivedAt ? `прибула із запізненням ${lb} хв` : `запізнення ${lb} хв`}</div>}
                      {t.status === "missed" && <div className="hint">{t.reason}</div>}</td>
                    <td className="hint">
                      {t.enRouteAt && <div>виїхала {time(t.enRouteAt)}</div>}
                      {t.arrivedAt && <div>на місці {time(t.arrivedAt)}</div>}
                      {t.status === "done" && t.doneAt && <div>завершено {time(t.doneAt)}</div>}
                      {t.visitId && <Link href={`/admin/visits/${t.visitId}`}>звіт</Link>}
                    </td>
                    <td>
                      {["planned", "en_route", "missed"].includes(t.status) && (
                        <details className="pop">
                          <summary className="btn ghost sm">Перенести</summary>
                          <form action={rescheduleTask} className="popf">
                            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} />
                            <label className="hint">На день (той самий виконавець)<input type="date" name="day" min={today} defaultValue={addDays(day < today ? today : day, 1)} /></label>
                            <button className="btn blue sm">Перенести</button>
                          </form>
                          <form action={rescheduleTask} className="popf">
                            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><input type="hidden" name="day" value="" />
                            <button className="btn ghost sm">↩ У пул (інший виконавець)</button>
                          </form>
                        </details>
                      )}
                      {["planned", "en_route", "on_site"].includes(t.status) && (
                        <details className="pop">
                          <summary className="btn ghost sm">Не відбувся</summary>
                          <form action={setTaskStatus} className="popf">
                            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="missed" /><input type="hidden" name="back" value={back} />
                            <select name="reason" required defaultValue="">{[<option key="" value="" disabled>Причина…</option>, ...MISSED_REASONS.map((r) => <option key={r}>{r}</option>)]}</select>
                            <input name="other" placeholder="Подробиці" />
                            <button className="btn danger sm">Підтвердити</button>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>);
              })}</tbody>
            </table></div>
          </div>
        );
      })}
      <p className="hint">Сторінка оновлюється кожні 30 секунд. Статуси «у дорозі» й «на місці» ставить медсестра в мобільній формі; «завершено» — автоматично, коли надіслано звіт.</p>
    </>
  );
}
