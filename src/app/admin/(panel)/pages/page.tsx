import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import Flash from "@/components/admin/Flash";

export default async function Pages({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const db = await getDb();
  const rows = await db.select().from(s.pages).orderBy(asc(s.pages.sort), asc(s.pages.id));
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Сторінки сайту</h1><Link className="btn blue sm" href="/admin/pages/new">+ Нова сторінка</Link></div>
      <p className="hint">Окремі сторінки на кшталт «Про службу» чи «Контакти». Контакти й години роботи беруться з «Налаштувань сайту».</p>
      <div className="wrap"><table className="t">
        <thead><tr><th>Порядок</th><th>Сторінка</th><th>Адреса</th><th>Де показується</th><th>Оновлено</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} className={p.published ? "" : "off"}>
            <td>{p.sort}</td>
            <td><Link href={`/admin/pages/${p.id}`}>{p.title}</Link></td>
            <td><a href={`/${p.slug}`} target="_blank">/{p.slug} ↗</a></td>
            <td>{p.published ? [p.showInMenu && "меню", p.showInFooter && "підвал"].filter(Boolean).join(", ") || "лише за посиланням" : "чернетка"}</td>
            <td>{dateTime(p.updatedAt)}</td>
          </tr>))}
        </tbody>
      </table></div>
    </>
  );
}
