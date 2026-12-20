import Link from "next/link";
import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { Session } from "@/lib/auth";
import { kyivDay, MISSED_REASONS, TASK_STATUSES, time } from "@/lib/format";
import { toMin } from "@/lib/route";
import { setTaskStatus } from "@/app/admin/plan-actions";

/** Опублікований маршрут на сьогодні з кнопками статусу (ФТ-19, ФТ-21). */
export default async function MobileRoute({ me }: { me: Session }) {
  const db = await getDb();
  const today = kyivDay();
  const rows = await db.select({ t: s.visitTasks, name: s.patients.fullName, address: s.patients.address, area: s.patients.area, phone: s.patients.phone, lat: s.patients.lat, lng: s.patients.lng })
    .from(s.visitTasks).innerJoin(s.patients, eq(s.patients.id, s.visitTasks.patientId))
    .where(and(eq(s.visitTasks.day, today), eq(s.visitTasks.staffId, me.userId), isNotNull(s.visitTasks.publishedAt),
      inArray(s.visitTasks.status, ["planned", "en_route", "on_site", "done", "missed"])))
    .orderBy(asc(s.visitTasks.seq));
  if (!rows.length) return null;
  const nowMin = toMin(time(new Date()));
  const left = rows.filter((r) => !["done", "missed"].includes(r.t.status)).length;
  return (
    <section className="route">
      <h2>Маршрут на сьогодні <span className="muted">· залишилось {left} з {rows.length}</span></h2>
      <ol>
        {rows.map(({ t, ...p }) => {
          const late = t.status === "planned" && t.plannedTime && nowMin > toMin(t.plannedTime) + 15;
          const closed = t.status === "done" || t.status === "missed";
          const nav = p.lat != null && p.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}` : p.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.address}, Київ`)}` : null;
          return (
            <li key={t.id} className={`rt ${t.status}${late ? " late" : ""}`}>
              <div className="ptop"><b>{t.plannedTime ?? "—"} · {p.name}</b><span className={`ts ${t.status}`}>{TASK_STATUSES[t.status]}</span></div>
              <div className="muted">{[p.address, p.area].filter(Boolean).join(", ")}{t.windowFrom && ` · вікно ${t.windowFrom}–${t.windowTo}`}</div>
              {t.note && <div className="muted">📝 {t.note}</div>}
              {late && <div className="lateflag">Запізнення — повідомте родину або координатора</div>}
              {t.status === "missed" && <div className="muted">Причина: {t.reason}</div>}
              {t.status === "on_site" && t.arrivedAt && <div className="muted">На місці з {time(t.arrivedAt)}</div>}
              {!closed && (
                <div className="rt-acts">
                  {nav && <a className="sm2" href={nav} target="_blank" rel="noreferrer">🧭 Навігатор</a>}
                  {p.phone && <a className="sm2" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>📞</a>}
                  {t.status === "planned" && <form action={setTaskStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="en_route" /><button className="sm2">🚗 Виїхала</button></form>}
                  {t.status !== "on_site" && <form action={setTaskStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="on_site" /><button className="sm2">📍 На місці</button></form>}
                </div>
              )}
              {!closed && <Link className="big" href={`/admin/m/visit/${t.patientId}?task=${t.id}`}>{t.status === "on_site" ? "Заповнити звіт" : "Візит"}</Link>}
              {!closed && (
                <details className="miss">
                  <summary>Візит не відбувся</summary>
                  <form action={setTaskStatus}>
                    <input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="missed" />
                    <select name="reason" required defaultValue="">
                      <option value="" disabled>Причина…</option>
                      {MISSED_REASONS.map((r) => <option key={r}>{r}</option>)}
                    </select>
                    <input name="other" placeholder="Подробиці (для «Інше»)" />
                    <button className="sm2 red">Підтвердити</button>
                  </form>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
