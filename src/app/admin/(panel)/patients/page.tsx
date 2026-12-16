import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, PATIENT_STATUSES, VISIT_STATUSES } from "@/lib/format";
import Flash from "@/components/admin/Flash";

export default async function Patients({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  const nurse = alias(s.users, "nurse");
  const last = db.select({
    patientId: s.visits.patientId,
    at: sql<Date>`max(${s.visits.startedAt})`.as("at"),
  }).from(s.visits).groupBy(s.visits.patientId).as("last");
  const rows = await db.select({ p: s.patients, pkg: s.packages.name, nurse: nurse.name, lastAt: last.at })
    .from(s.patients)
    .leftJoin(s.packages, eq(s.packages.id, s.patients.packageId))
    .leftJoin(nurse, eq(nurse.id, s.patients.nurseId))
    .leftJoin(last, eq(last.patientId, s.patients.id))
    .where(me.role === "nurse" ? eq(s.patients.nurseId, me.userId) : undefined)
    .orderBy(desc(s.patients.createdAt));
  const lastStatus = new Map<number, keyof typeof VISIT_STATUSES>();
  for (const r of await db.selectDistinctOn([s.visits.patientId], { pid: s.visits.patientId, st: s.visits.status })
    .from(s.visits).orderBy(s.visits.patientId, desc(s.visits.startedAt))) lastStatus.set(r.pid, r.st);
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>{me.role === "nurse" ? "Мої пацієнти" : "Пацієнти"}</h1>
        {me.role !== "nurse" && <Link className="btn blue sm" href="/admin/patients/new">+ Новий пацієнт</Link>}</div>
      {rows.length === 0 ? <div className="card">Пацієнтів поки немає. Пацієнта можна створити з заявки або кнопкою вище.</div> : (
        <div className="wrap"><table className="t">
          <thead><tr><th>Пацієнт</th><th>Пакет</th><th>Медсестра</th><th>Останній візит</th><th>Статус</th></tr></thead>
          <tbody>{rows.map(({ p, pkg, nurse, lastAt }) => {
            const ls = lastStatus.get(p.id);
            return (
              <tr key={p.id}>
                <td><Link href={`/admin/patients/${p.id}`}>{p.fullName}</Link><div className="hint">{[p.birthYear && `${p.birthYear} р.н.`, p.area].filter(Boolean).join(" · ")}</div></td>
                <td>{pkg ?? "—"}</td>
                <td>{nurse ?? <span className="off">не призначено</span>}</td>
                <td>{lastAt ? <>{dateTime(new Date(lastAt))} {ls && <span className={`st ${ls}`}>{VISIT_STATUSES[ls]}</span>}</> : <span className="off">ще не було</span>}</td>
                <td><span className={`st ${p.status}`}>{PATIENT_STATUSES[p.status]}</span></td>
              </tr>);
          })}</tbody>
        </table></div>
      )}
    </>
  );
}
