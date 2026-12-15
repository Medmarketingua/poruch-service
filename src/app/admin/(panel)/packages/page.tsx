import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, price } from "@/lib/format";
import Flash from "@/components/admin/Flash";

export default async function Packages({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const db = await getDb();
  const rows = await db.select().from(s.packages).orderBy(asc(s.packages.sort), asc(s.packages.id));
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Пакети підписки</h1><Link className="btn blue sm" href="/admin/packages/new">+ Новий пакет</Link></div>
      <p className="hint">Зміни одразу з&apos;являються на сайті. Вимкнений пакет зникає з сайту, але лишається в базі.</p>
      <div className="wrap"><table className="t">
        <thead><tr><th>Порядок</th><th>Назва</th><th>Ціна, грн/міс</th><th>Візити медсестри / лікаря</th><th>Статус</th><th>Оновлено</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} className={p.active ? "" : "off"}>
            <td>{p.sort}</td>
            <td><Link href={`/admin/packages/${p.id}`}>{p.name}</Link>{p.highlighted && <> <span className="tag">виділено</span></>}<div className="hint">{p.tagline}</div></td>
            <td>{price(p.priceFrom, p.priceTo)}</td>
            <td>{p.nurseVisitsPerMonth ?? "—"} / {p.doctorVisitsPerMonth ?? "—"}</td>
            <td>{p.active ? "на сайті" : "вимкнено"}</td>
            <td>{dateTime(p.updatedAt)}</td>
          </tr>))}
        </tbody>
      </table></div>
    </>
  );
}
