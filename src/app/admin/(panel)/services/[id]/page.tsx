import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import Flash from "@/components/admin/Flash";
import { deleteService, saveService } from "../../../actions";

export default async function EditService({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const { id } = await params;
  const isNew = id === "new";
  let v: typeof s.services.$inferSelect | undefined;
  if (!isNew) {
    const db = await getDb();
    [v] = await db.select().from(s.services).where(eq(s.services.id, Number(id)));
    if (!v) notFound();
  }
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>{isNew ? "Нова послуга" : v!.name}</h1><Link className="btn ghost sm" href="/admin/services">← До списку</Link></div>
      <form className="card form" action={saveService}>
        <input type="hidden" name="id" value={id} />
        <label className="w">Назва<input name="name" required defaultValue={v?.name} /></label>
        <label className="w">Опис<input name="description" defaultValue={v?.description} /></label>
        <label>Ціна від, грн<input name="priceFrom" type="number" min={0} step={10} required defaultValue={v?.priceFrom} /></label>
        <label>Ціна до, грн<input name="priceTo" type="number" min={0} step={10} defaultValue={v?.priceTo ?? ""} /></label>
        <label>Одиниця<input name="unit" defaultValue={v?.unit ?? "за послугу"} /></label>
        <label>Порядок<input name="sort" type="number" defaultValue={v?.sort ?? 0} /></label>
        <label className="chk w"><input type="checkbox" name="active" defaultChecked={v?.active ?? true} /> Показувати на сайті</label>
        <div className="acts"><button className="btn blue">Зберегти</button></div>
      </form>
      {!isNew && <form action={deleteService} className="card"><input type="hidden" name="id" value={id} /><button className="btn danger sm">Видалити послугу</button></form>}
    </>
  );
}
