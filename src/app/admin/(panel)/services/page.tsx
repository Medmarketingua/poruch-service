import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { price } from "@/lib/format";
import Flash from "@/components/admin/Flash";

export default async function Services({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const db = await getDb();
  const rows = await db.select().from(s.services).orderBy(asc(s.services.sort), asc(s.services.id));
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Додаткові послуги</h1><Link className="btn blue sm" href="/admin/services/new">+ Нова послуга</Link></div>
      <div className="wrap"><table className="t">
        <thead><tr><th>Порядок</th><th>Послуга</th><th>Ціна, грн</th><th>Статус</th></tr></thead>
        <tbody>{rows.map((v) => (
          <tr key={v.id} className={v.active ? "" : "off"}>
            <td>{v.sort}</td>
            <td><Link href={`/admin/services/${v.id}`}>{v.name}</Link><div className="hint">{v.description}</div></td>
            <td>{price(v.priceFrom, v.priceTo)} <span className="hint">{v.unit}</span></td>
            <td>{v.active ? "на сайті" : "вимкнено"}</td>
          </tr>))}
        </tbody>
      </table></div>
    </>
  );
}
