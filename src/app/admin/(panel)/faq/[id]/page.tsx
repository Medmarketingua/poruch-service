import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import Flash from "@/components/admin/Flash";
import { deleteFaq, saveFaq } from "../../../actions";

export default async function EditFaq({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const { id } = await params;
  const isNew = id === "new";
  let q: typeof s.faq.$inferSelect | undefined;
  if (!isNew) {
    const db = await getDb();
    [q] = await db.select().from(s.faq).where(eq(s.faq.id, Number(id)));
    if (!q) notFound();
  }
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>{isNew ? "Нове запитання" : "Редагувати запитання"}</h1><Link className="btn ghost sm" href="/admin/faq">← До списку</Link></div>
      <form className="card form" action={saveFaq}>
        <input type="hidden" name="id" value={id} />
        <label className="w">Запитання<input name="question" required defaultValue={q?.question} /></label>
        <label className="w">Відповідь<textarea name="answer" rows={5} required defaultValue={q?.answer} /></label>
        <label>Порядок<input name="sort" type="number" defaultValue={q?.sort ?? 0} /></label>
        <label className="chk" style={{ alignSelf: "end" }}><input type="checkbox" name="active" defaultChecked={q?.active ?? true} /> Показувати на сайті</label>
        <div className="acts"><button className="btn blue">Зберегти</button></div>
      </form>
      {!isNew && <form action={deleteFaq} className="card"><input type="hidden" name="id" value={id} /><button className="btn danger sm">Видалити</button></form>}
    </>
  );
}
