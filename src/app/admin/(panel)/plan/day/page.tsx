import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { addDays, dayTitle, isDay, kyivDay, ROLES, SHIFT_KINDS } from "@/lib/format";
import { availability, getBase } from "@/lib/planning";
import { schedule, toMin } from "@/lib/route";
import Flash from "@/components/admin/Flash";
import PlanTabs from "@/components/admin/PlanTabs";
import RoutePlanner from "@/components/admin/RoutePlannerClient";
import { assignTask, autoOrder, publishRoute, unassignTask } from "@/app/admin/plan-actions";

export default async function PlanDay({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin", "doctor"]);
  const sp = await searchParams;
  const today = kyivDay();
  const day = isDay(sp.day) ? sp.day : addDays(today, 1);
  const avs = await availability(day);
  const staffId = Number(sp.staff) || avs.find((a) => a.kind === "shift" && a.role === "nurse")?.id || avs[0]?.id || 0;
  const av = avs.find((a) => a.id === staffId);
  const db = await getDb();
  const base = await getBase();
  const cols = {
    t: s.visitTasks, name: s.patients.fullName, address: s.patients.address, area: s.patients.area, lat: s.patients.lat, lng: s.patients.lng,
  };
  const route = staffId ? await db.select(cols).from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .where(and(eq(s.visitTasks.day, day), eq(s.visitTasks.staffId, staffId), inArray(s.visitTasks.status, ["planned", "en_route", "on_site", "done", "missed"])))
    .orderBy(asc(s.visitTasks.seq), asc(s.visitTasks.id)) : [];
  const pool = av ? await db.select(cols).from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .where(and(eq(s.visitTasks.status, "pool"), eq(s.visitTasks.role, av.role === "doctor" ? "doctor" : "nurse")))
    .orderBy(asc(s.visitTasks.dueBy)) : [];
  const active = route.filter((r) => r.t.status !== "missed");
  const sch = schedule(active.map((r) => ({ ...r.t, lat: r.lat, lng: r.lng })), av?.from ?? "09:00", base);
  const published = route.some((r) => r.t.publishedAt);
  const unpublished = route.some((r) => !r.t.publishedAt && r.t.status === "planned");
  const overShift = av && active.length > 0 && toMin(sch.end) > toMin(av.to);
  const noPoint = route.filter((r) => r.lat == null).length;
  const toStop = (r: (typeof route)[number]) => ({
    id: r.t.id, patientId: r.t.patientId, name: r.name, address: [r.address, r.area].filter(Boolean).join(", "),
    lat: r.lat, lng: r.lng, minutes: r.t.minutes, windowFrom: r.t.windowFrom, windowTo: r.t.windowTo,
    priority: r.t.priority, status: r.t.status, dueBy: r.t.dueBy, note: r.t.note,
  });
  const backUrl = `/admin/plan/day?day=${day}&staff=${staffId}`;
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Маршрут на {dayTitle(day)}</h1></div>
      <PlanTabs cur="day" />
      <form className="card inl daypick" method="get">
        <label>День <input type="date" name="day" defaultValue={day} /></label>
        <label>Виконавець <select name="staff" defaultValue={staffId}>
          {avs.map((a) => <option key={a.id} value={a.id}>{a.name} · {ROLES[a.role]}{a.kind !== "shift" ? ` (${SHIFT_KINDS[a.kind].toLowerCase()})` : ""}</option>)}
        </select></label>
        <button className="btn sm">Показати</button>
        <span className="sp" />
        <Link className="btn ghost sm" href={`/admin/plan/day?day=${addDays(day, -1)}&staff=${staffId}`}>← </Link>
        <Link className="btn ghost sm" href={`/admin/plan/day?day=${addDays(day, 1)}&staff=${staffId}`}> →</Link>
      </form>
      {!av ? <div className="card">Немає активних медсестер і лікарів. Додайте їх у розділі «Користувачі».</div> : (
        <>
          <div className={`card avail ${av.kind}`}>
            {av.kind === "shift"
              ? <>Зміна <b>{av.from}–{av.to}</b>{av.car ? " · 🚗 службове авто" : " · без авто"}{!av.explicit && <span className="hint"> (за замовчуванням, змінити — у календарі)</span>}{av.note && ` · ${av.note}`}</>
              : <><b>{SHIFT_KINDS[av.kind]}</b> — у цей день {av.name} не працює. <Link href="/admin/plan/calendar">Календар</Link></>}
          </div>
          <div className="routebar">
            <div>
              {active.length > 0 && <>Візитів: <b>{active.length}</b> · завершення ≈ <b>{sch.end}</b> · ≈ {sch.km} км</>}
              {published && <span className="st active"> опубліковано</span>}
              {unpublished && published && <span className="st new"> є неопубліковані зміни</span>}
            </div>
            <div className="inl">
              <form action={autoOrder}><input type="hidden" name="day" value={day} /><input type="hidden" name="staffId" value={staffId} /><button className="btn ghost sm" disabled={!active.length}>⚡ Авто-порядок</button></form>
              <form action={publishRoute}><input type="hidden" name="day" value={day} /><input type="hidden" name="staffId" value={staffId} /><button className="btn blue sm" disabled={!active.length}>{published ? "Опублікувати ще раз" : "Опублікувати маршрут"}</button></form>
            </div>
          </div>
          {(overShift || noPoint > 0 || sch.rows.some((r) => r.late)) && (
            <div className="flash warn">
              {overShift && <div>Маршрут закінчується о {sch.end} — пізніше кінця зміни ({av.to}).</div>}
              {sch.rows.some((r) => r.late) && <div>Не встигаємо у вікно родини: {sch.rows.filter((r) => r.late).map((r) => active.find((a) => a.t.id === r.id)?.name).join(", ")}.</div>}
              {noPoint > 0 && <div>Без точки на карті: {noPoint}. Час дороги до них оцінено приблизно — додайте координати в картці пацієнта.</div>}
            </div>
          )}
          <RoutePlanner key={route.map((r) => `${r.t.id}:${r.t.status}:${r.t.seq}`).join(",")} day={day} staffId={staffId} start={av.from} base={base}
            route={route.map(toStop)} pool={pool.map(toStop)} today={today} />
          <div className="grid2">
            <div className="card">
              <h2 className="h2">Додати з пулу</h2>
              {pool.length === 0 ? <p className="off">Пул для {av.role === "doctor" ? "лікаря" : "медсестри"} порожній.</p> : (
                <ul className="poollist">{pool.map((r) => (
                  <li key={r.t.id} id={`pool-${r.t.id}`}>
                    <div><span className={`pri ${r.t.priority}`}>до {r.t.dueBy.slice(8, 10)}.{r.t.dueBy.slice(5, 7)}</span> <b>{r.name}</b>
                      <div className="hint">{[r.area, r.t.windowFrom && `вікно ${r.t.windowFrom}–${r.t.windowTo}`, `${r.t.minutes} хв`, r.lat == null && "немає точки"].filter(Boolean).join(" · ")}</div></div>
                    <form action={assignTask}><input type="hidden" name="id" value={r.t.id} /><input type="hidden" name="day" value={day} /><input type="hidden" name="staffId" value={staffId} /><input type="hidden" name="back" value={backUrl} />
                      <button className="btn sm" disabled={av.kind !== "shift" || day < today}>＋</button></form>
                  </li>))}</ul>
              )}
            </div>
            <div className="card">
              <h2 className="h2">Прибрати з маршруту</h2>
              {route.filter((r) => r.t.status === "planned").length === 0 ? <p className="off">Немає запланованих візитів.</p> : (
                <ul className="poollist">{route.filter((r) => r.t.status === "planned").map((r) => (
                  <li key={r.t.id}><div><b>{r.name}</b><div className="hint">{r.t.plannedTime ?? ""}</div></div>
                    <form action={unassignTask}><input type="hidden" name="id" value={r.t.id} /><input type="hidden" name="back" value={backUrl} /><button className="btn ghost sm">↩ у пул</button></form>
                  </li>))}</ul>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
