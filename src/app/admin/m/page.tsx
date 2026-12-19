import Link from "next/link";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { staffUnread } from "@/lib/chat";
import { dayLong, time } from "@/lib/format";
import MobileRoute from "@/components/admin/MobileRoute";
import Flash from "@/components/admin/Flash";

const kyivDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Kyiv" });

export default async function MobileHome({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  const conds = [ne(s.patients.status, "ended")];
  if (me.role === "nurse") conds.push(eq(s.patients.nurseId, me.userId));
  const pts = await db.select({ id: s.patients.id, fullName: s.patients.fullName, address: s.patients.address, area: s.patients.area })
    .from(s.patients).where(and(...conds));
  const ids = pts.map((p) => p.id);
  const visits = ids.length ? await db.select({ patientId: s.visits.patientId, startedAt: s.visits.startedAt, status: s.visits.status, nextVisitAt: s.visits.nextVisitAt })
    .from(s.visits).where(inArray(s.visits.patientId, ids)).orderBy(desc(s.visits.startedAt)) : [];
  const last = new Map<number, (typeof visits)[number]>();
  for (const v of visits) if (!last.has(v.patientId)) last.set(v.patientId, v);
  const unread = new Map((await staffUnread(me)).map((u) => [u.patientId, u.n]));
  const today = kyivDay(new Date());
  const rows = pts.map((p) => ({ ...p, last: last.get(p.id), next: last.get(p.id)?.nextVisitAt ?? null }))
    .sort((a, b) => (a.next?.getTime() ?? Infinity) - (b.next?.getTime() ?? Infinity));
  return (
    <>
      <h1>{dayLong(new Date())}</h1>
      <Flash searchParams={searchParams} />
      <MobileRoute me={me} />
      <h2 className="allh">Усі пацієнти</h2>
      {rows.length === 0 && <p className="muted">Пацієнтів поки немає. Їх призначає адміністратор.</p>}
      <ul className="plist">
        {rows.map((p) => {
          const isToday = p.next && kyivDay(p.next) === today;
          const overdue = p.next && p.next < new Date() && !isToday;
          return (
            <li key={p.id} className={isToday ? "today" : overdue ? "overdue" : ""}>
              <div className="ptop">
                <b>{p.fullName}</b>
                {unread.get(p.id) ? <Link className="unread" href={`/admin/patients/${p.id}/chat`}>✉ {unread.get(p.id)}</Link> : null}
              </div>
              <div className="muted">{[p.address, p.area].filter(Boolean).join(", ") || "адреса не вказана"}</div>
              <div className="muted">
                {p.next ? <>Наступний візит: <b>{isToday ? "сьогодні" : dayLong(p.next)}, {time(p.next)}</b>{overdue ? " · прострочено" : ""}</> : "Наступний візит не заплановано"}
              </div>
              {p.last && <div className="muted"><span className={`dot ${p.last.status}`} />Останній: {dayLong(p.last.startedAt)}</div>}
              <Link className="big" href={`/admin/m/visit/${p.id}`}>Візит</Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
