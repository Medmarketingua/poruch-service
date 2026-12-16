import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { staffUnread } from "@/lib/chat";

export default async function Messages() {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  const last = sql<Date>`max(${s.messages.createdAt})`;
  const q = db.select({ id: s.patients.id, fullName: s.patients.fullName, nurseId: s.patients.nurseId, last, total: sql<number>`count(*)::int` })
    .from(s.messages).innerJoin(s.patients, eq(s.patients.id, s.messages.patientId))
    .groupBy(s.patients.id).orderBy(desc(last));
  const rows = (await q).filter((r) => me.role !== "nurse" || r.nurseId === me.userId);
  const unread = new Map((await staffUnread(me)).map((u) => [u.patientId, u.n]));
  return (
    <>
      <h1>Повідомлення родин</h1>
      <div className="card">
        {rows.length === 0 ? <p className="hint">Родини ще нічого не писали. Чат кожного пацієнта є на його картці.</p> : (
          <div className="wrap"><table className="t">
            <thead><tr><th>Пацієнт</th><th>Останнє</th><th>Усього</th><th>Нові</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/admin/patients/${r.id}/chat`}>{r.fullName}</Link></td>
                <td>{dateTime(new Date(r.last))}</td>
                <td>{r.total}</td>
                <td>{unread.get(r.id) ? <span className="badge">{unread.get(r.id)}</span> : "—"}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
