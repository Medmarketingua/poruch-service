import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, LEAD_STATUSES, type LeadStatus } from "@/lib/format";

export default async function Leads({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireUser(["admin", "doctor"]);
  const { status } = await searchParams;
  const st = status && status in LEAD_STATUSES ? (status as LeadStatus) : undefined;
  const db = await getDb();
  const rows = await db.select({ l: s.leads, pkg: s.packages.name }).from(s.leads)
    .leftJoin(s.packages, eq(s.packages.id, s.leads.packageId))
    .where(st ? eq(s.leads.status, st) : undefined)
    .orderBy(desc(s.leads.createdAt)).limit(300);
  return (
    <>
      <div className="bar"><h1>Заявки</h1></div>
      <nav className="filters">
        <Link href="/admin/leads" aria-current={!st}>Усі</Link>
        {Object.entries(LEAD_STATUSES).map(([k, v]) => <Link key={k} href={`/admin/leads?status=${k}`} aria-current={st === k}>{v}</Link>)}
      </nav>
      {rows.length === 0 ? <div className="card">Заявок поки немає.</div> : (
        <div className="wrap"><table className="t">
          <thead><tr><th>№</th><th>Дата</th><th>Хто</th><th>Контакт</th><th>Район</th><th>Пакет</th><th>Статус</th></tr></thead>
          <tbody>{rows.map(({ l, pkg }) => (
            <tr key={l.id}>
              <td><Link href={`/admin/leads/${l.id}`}>#{l.id}</Link></td>
              <td>{dateTime(l.createdAt)}</td>
              <td>{l.name}<div className="hint">{[l.relation, l.country].filter(Boolean).join(" · ")}</div></td>
              <td>{l.contact}</td>
              <td>{l.area}</td>
              <td>{pkg ?? <span className="off">не обрано</span>}</td>
              <td><span className={`st ${l.status}`}>{LEAD_STATUSES[l.status]}</span></td>
            </tr>))}
          </tbody>
        </table></div>
      )}
    </>
  );
}
