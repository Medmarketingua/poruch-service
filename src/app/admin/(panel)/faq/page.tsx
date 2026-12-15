import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import Flash from "@/components/admin/Flash";

export default async function Faq({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const db = await getDb();
  const rows = await db.select().from(s.faq).orderBy(asc(s.faq.sort), asc(s.faq.id));
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Часті запитання</h1><Link className="btn blue sm" href="/admin/faq/new">+ Нове запитання</Link></div>
      <div className="wrap"><table className="t">
        <thead><tr><th>Порядок</th><th>Запитання</th><th>Статус</th></tr></thead>
        <tbody>{rows.map((q) => (
          <tr key={q.id} className={q.active ? "" : "off"}><td>{q.sort}</td><td><Link href={`/admin/faq/${q.id}`}>{q.question}</Link></td><td>{q.active ? "на сайті" : "вимкнено"}</td></tr>))}
        </tbody>
      </table></div>
    </>
  );
}
