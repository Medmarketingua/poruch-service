import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import Flash from "@/components/admin/Flash";
import { deletePackage, savePackage } from "../../../actions";

export default async function EditPackage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const { id } = await params;
  const isNew = id === "new";
  let p: typeof s.packages.$inferSelect | undefined;
  if (!isNew) {
    const db = await getDb();
    [p] = await db.select().from(s.packages).where(eq(s.packages.id, Number(id)));
    if (!p) notFound();
  }
  const features = (p?.features ?? []).map((f) => `${f.label} | ${f.value}`).join("\n");
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>{isNew ? "Новий пакет" : `Пакет «${p!.name}»`}</h1><Link className="btn ghost sm" href="/admin/packages">← До списку</Link></div>
      <form className="card form" action={savePackage}>
        <input type="hidden" name="id" value={id} />
        <label>Назва<input name="name" required defaultValue={p?.name} /></label>
        <label>Код для посилань <span className="hint">латиницею, напр. standard</span><input name="slug" required pattern="[a-z0-9\-]+" defaultValue={p?.slug} /></label>
        <label className="w">Для кого (підзаголовок)<input name="tagline" defaultValue={p?.tagline} /></label>
        <label>Ціна від, грн/міс<input name="priceFrom" type="number" min={0} step={50} required defaultValue={p?.priceFrom} /></label>
        <label>Ціна до, грн/міс <span className="hint">порожньо — одна ціна</span><input name="priceTo" type="number" min={0} step={50} defaultValue={p?.priceTo ?? ""} /></label>
        <label>Візитів медсестри на місяць <span className="hint">для планування й обліку</span><input name="nurseVisitsPerMonth" type="number" min={0} defaultValue={p?.nurseVisitsPerMonth ?? ""} /></label>
        <label>Візитів лікаря на місяць<input name="doctorVisitsPerMonth" type="number" min={0} defaultValue={p?.doctorVisitsPerMonth ?? ""} /></label>
        <label className="w">Що входить <span className="hint">кожен рядок: «Назва | значення», напр. «Візити медсестри | щотижня»</span>
          <textarea name="features" rows={6} defaultValue={features} /></label>
        <label>Порядок на сайті<input name="sort" type="number" defaultValue={p?.sort ?? 0} /></label>
        <div style={{ display: "grid", gap: 10, alignContent: "end" }}>
          <label className="chk"><input type="checkbox" name="active" defaultChecked={p?.active ?? true} /> Показувати на сайті</label>
          <label className="chk"><input type="checkbox" name="highlighted" defaultChecked={p?.highlighted ?? false} /> Виділити як «найчастіше обирають»</label>
        </div>
        <div className="acts"><button className="btn blue">Зберегти</button></div>
      </form>
      {!isNew && (
        <form action={deletePackage} className="card">
          <input type="hidden" name="id" value={id} />
          <p className="hint">Видалення назавжди прибирає пакет. Якщо пакет потрібен для історії заявок, краще просто вимкнути його.</p>
          <button className="btn danger sm">Видалити пакет</button>
        </form>
      )}
    </>
  );
}
