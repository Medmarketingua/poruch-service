import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, LEAD_STATUSES, type LeadStatus } from "@/lib/format";
import Flash from "@/components/admin/Flash";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  const byStatus = await db.select({ status: s.leads.status, n: sql<number>`count(*)::int` }).from(s.leads).groupBy(s.leads.status);
  const count = (k: LeadStatus) => byStatus.find((r) => r.status === k)?.n ?? 0;
  const [{ week }] = await db.select({ week: sql<number>`count(*)::int` }).from(s.leads).where(sql`${s.leads.createdAt} > now() - interval '7 days'`);
  const log = me.role === "admin"
    ? await db.select({ at: s.auditLog.at, action: s.auditLog.action, entity: s.auditLog.entity, entityId: s.auditLog.entityId, who: s.users.name })
        .from(s.auditLog).leftJoin(s.users, eq(s.users.id, s.auditLog.userId)).orderBy(desc(s.auditLog.at)).limit(10)
    : [];
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Огляд</h1></div>
      {me.role === "nurse" ? (
        <div className="card">Ваші пацієнти й звіти про візити — у розділі <Link href="/admin/patients">«Мої пацієнти»</Link>.</div>
      ) : (
        <div className="stats">
          <Link className="card" href="/admin/leads?status=new" style={{ textDecoration: "none" }}>Нові заявки<strong>{count("new")}</strong></Link>
          <div className="card">Заявок за 7 днів<strong>{week}</strong></div>
          <div className="card">В роботі<strong>{count("contacted") + count("consultation") + count("contract")}</strong></div>
          <div className="card">Обслуговуються<strong>{count("active")}</strong></div>
        </div>
      )}
      {log.length > 0 && (
        <div className="card">
          <h2 style={{ fontSize: 18 }}>Останні дії</h2>
          <div className="wrap"><table className="t"><tbody>
            {log.map((l, i) => <tr key={i}><td>{dateTime(l.at)}</td><td>{l.who ?? "—"}</td><td>{l.action} · {l.entity}{l.entityId ? ` #${l.entityId}` : ""}</td></tr>)}
          </tbody></table></div>
        </div>
      )}
      <p className="hint">Статуси заявок: {Object.values(LEAD_STATUSES).join(" → ")}</p>
    </>
  );
}
