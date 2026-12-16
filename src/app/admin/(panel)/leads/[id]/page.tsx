import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime, LEAD_STATUSES } from "@/lib/format";
import Flash from "@/components/admin/Flash";
import { updateLead } from "../../../actions";

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin", "doctor"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const [row] = await db.select({ l: s.leads, pkg: s.packages.name }).from(s.leads)
    .leftJoin(s.packages, eq(s.packages.id, s.leads.packageId)).where(eq(s.leads.id, id));
  if (!row) notFound();
  const l = row.l;
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Заявка #{l.id}</h1><div className="inline"><Link className="btn blue sm" href={`/admin/patients/new?lead=${l.id}`}>Створити пацієнта</Link><Link className="btn ghost sm" href="/admin/leads">← До списку</Link></div></div>
      <div className="card">
        <dl className="kv">
          <dt>Отримано</dt><dd>{dateTime(l.createdAt)}</dd>
          <dt>Ім&apos;я</dt><dd>{l.name}</dd>
          <dt>Контакт</dt><dd>{l.contact}</dd>
          <dt>Країна</dt><dd>{l.country || "—"}</dd>
          <dt>Ким доводиться</dt><dd>{l.relation || "—"}</dd>
          <dt>Район пацієнта</dt><dd>{l.area || "—"}</dd>
          <dt>Пакет</dt><dd>{row.pkg ?? "не обрано"}</dd>
          <dt>Про здоров&apos;я й побут</dt><dd>{l.note || "—"}</dd>
          <dt>Згода на обробку даних</dt><dd>{l.consent ? "так" : "ні"}</dd>
        </dl>
      </div>
      <form className="card form" action={updateLead}>
        <input type="hidden" name="id" value={l.id} />
        <label>Статус
          <select name="status" defaultValue={l.status}>{Object.entries(LEAD_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <div className="hint" style={{ alignSelf: "end" }}>Оновлено: {dateTime(l.updatedAt)}</div>
        <label className="w">Нотатки служби<textarea name="adminNote" defaultValue={l.adminNote} placeholder="Домовились про огляд лікаря на …" /></label>
        <div className="acts"><button className="btn blue">Зберегти</button></div>
      </form>
    </>
  );
}
