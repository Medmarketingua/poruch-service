import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import Flash from "@/components/admin/Flash";
import { deletePage } from "../../../actions";
import PageForm from "./PageForm";

export default async function EditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const { id } = await params;
  const isNew = id === "new";
  let p: typeof s.pages.$inferSelect | undefined;
  if (!isNew) {
    const db = await getDb();
    [p] = await db.select().from(s.pages).where(eq(s.pages.id, Number(id)));
    if (!p) notFound();
  }
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar">
        <h1>{isNew ? "Нова сторінка" : p!.title}</h1>
        <div style={{ display: "flex", gap: 8 }}>
          {!isNew && <a className="btn ghost sm" href={`/${p!.slug}`} target="_blank">Відкрити на сайті ↗</a>}
          <Link className="btn ghost sm" href="/admin/pages">← До списку</Link>
        </div>
      </div>
      <PageForm id={id} page={p} />
      {!isNew && (
        <form action={deletePage} className="card">
          <input type="hidden" name="id" value={id} />
          <p className="hint">Щоб тимчасово сховати сторінку, краще зняти «Опубліковано».</p>
          <button className="btn danger sm">Видалити сторінку</button>
        </form>
      )}
    </>
  );
}
