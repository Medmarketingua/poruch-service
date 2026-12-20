import Link from "next/link";
import { and, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { addDays, dayShort, isDay, kyivDay, ROLES, SHIFT_KINDS } from "@/lib/format";
import { availability } from "@/lib/planning";
import Flash from "@/components/admin/Flash";
import PlanTabs from "@/components/admin/PlanTabs";
import { saveShift } from "@/app/admin/plan-actions";

const DAYS = 14;

function monday(day: string) {
  const wd = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -wd);
}

export default async function Calendar({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor"]);
  const sp = await searchParams;
  const today = kyivDay();
  const from = monday(isDay(sp.from) ? sp.from : today);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const avs = await Promise.all(days.map((d) => availability(d)));
  const staff = avs[0];
  const db = await getDb();
  const tasks = await db.select({ day: s.visitTasks.day, staffId: s.visitTasks.staffId }).from(s.visitTasks)
    .where(and(gte(s.visitTasks.day, from), lte(s.visitTasks.day, days[DAYS - 1]), inArray(s.visitTasks.status, ["planned", "en_route", "on_site", "done", "missed"])));
  const isAdmin = me.role === "admin";
  const back = `/admin/plan/calendar?from=${from}`;
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Календар служби</h1>
        <div className="inl">
          <Link className="btn ghost sm" href={`/admin/plan/calendar?from=${addDays(from, -7)}`}>← тиждень</Link>
          <Link className="btn ghost sm" href="/admin/plan/calendar">Сьогодні</Link>
          <Link className="btn ghost sm" href={`/admin/plan/calendar?from=${addDays(from, 7)}`}>тиждень →</Link>
        </div></div>
      <PlanTabs cur="calendar" />
      <p className="hint">Без запису в календарі: будні — зміна 09:00–17:00, вихідні — не працює. {isAdmin ? "Натисніть клітинку, щоб змінити день." : "Змінює адміністратор."}</p>
      <div className="wrap"><table className="t cal">
        <thead><tr><th>Персонал</th>{days.map((d) => <th key={d} className={d === today ? "today" : ""}>{dayShort(d)}</th>)}</tr></thead>
        <tbody>{staff.map((u) => (
          <tr key={u.id}>
            <td><b>{u.name}</b><div className="hint">{ROLES[u.role]}</div></td>
            {days.map((d, i) => {
              const a = avs[i].find((x) => x.id === u.id)!;
              const n = tasks.filter((t) => t.day === d && t.staffId === u.id).length;
              const label = a.kind === "shift" ? `${a.from}–${a.to}` : SHIFT_KINDS[a.kind];
              const cell = (
                <>
                  <span className="cl">{label}</span>
                  {a.kind === "shift" && a.car && <span title="службове авто">🚗</span>}
                  {n > 0 && <span className={`cn ${a.kind !== "shift" ? "bad" : ""}`} title="візитів у маршруті">{n}</span>}
                </>
              );
              return (
                <td key={d} className={`k-${a.kind} ${a.explicit ? "" : "dflt"} ${d === today ? "today" : ""}`}>
                  {!isAdmin ? cell : (
                    <details className="pop">
                      <summary>{cell}</summary>
                      <form action={saveShift} className="popf">
                        <input type="hidden" name="userId" value={u.id} /><input type="hidden" name="back" value={back} />
                        <b>{u.name}</b>
                        <label className="hint">З дня<input type="date" name="day" defaultValue={d} required /></label>
                        <label className="hint">По день <span>(для відпустки — діапазон)</span><input type="date" name="until" defaultValue={d} /></label>
                        <select name="kind" defaultValue={a.kind}>{Object.entries(SHIFT_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <span className="inl"><input type="time" name="from" defaultValue={a.from} required /> – <input type="time" name="to" defaultValue={a.to} required /></span>
                        <label className="chk"><input type="checkbox" name="car" defaultChecked={a.car} /> службове авто</label>
                        <input name="note" placeholder="Примітка" defaultValue={a.note} maxLength={200} />
                        <button className="btn blue sm">Зберегти</button>
                      </form>
                    </details>
                  )}
                </td>
              );
            })}
          </tr>))}</tbody>
      </table></div>
    </>
  );
}
