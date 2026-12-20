import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { ACCESS_LEVELS } from "@/lib/family-auth";
import { assertPatientAccess } from "@/app/admin/care-actions";
import { revokeConsent } from "@/app/admin/consent-actions";
import ConsentForm from "@/components/admin/ConsentForm";

const KIND: Record<string, string> = { pd: "Обробка персональних даних", intervention: "Згода на втручання", proxy: "Довірена особа", family: "Доступ родича" };

export default async function ConsentPage({ params, searchParams }: { params: Promise<{ pid: string }>; searchParams: Promise<{ saved?: string }> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const pid = Number((await params).pid);
  if (!Number.isInteger(pid)) notFound();
  await assertPatientAccess(me, pid);
  const sp = await searchParams;
  const db = await getDb();
  const [p] = await db.select({ fullName: s.patients.fullName }).from(s.patients).where(eq(s.patients.id, pid));
  if (!p) notFound();
  const rels = await db.select({ id: s.relatives.id, name: s.relatives.name, relation: s.patientRelatives.relation, level: s.patientRelatives.accessLevel })
    .from(s.patientRelatives).innerJoin(s.relatives, eq(s.relatives.id, s.patientRelatives.relativeId)).where(eq(s.patientRelatives.patientId, pid)).orderBy(s.relatives.id);
  const who = alias(s.users, "who");
  const list = await db.select({ c: s.consents, rel: s.relatives.name, who: who.name }).from(s.consents)
    .leftJoin(s.relatives, eq(s.relatives.id, s.consents.relativeId)).leftJoin(who, eq(who.id, s.consents.recordedBy))
    .where(eq(s.consents.patientId, pid)).orderBy(desc(s.consents.givenAt));
  const active = list.filter((x) => !x.c.revokedAt);
  return (
    <>
      <p className="back"><Link href={`/admin/patients/${pid}`}>← Картка пацієнта</Link></p>
      <h1>Згоди · {p.fullName}</h1>
      {sp.saved && <p className="saved">Збережено ✓</p>}

      <section className="clist">
        <h2>Що зараз бачать родичі</h2>
        {rels.length === 0 ? <p className="muted">Родичів не прив&apos;язано.</p> : rels.map((r) => (
          <div key={r.id}><b>{r.name}</b>{r.relation ? ` (${r.relation})` : ""}: {ACCESS_LEVELS[r.level].toLowerCase()}</div>))}
      </section>

      <section className="clist">
        <h2>Чинні згоди</h2>
        {active.length === 0 && <p className="muted">Згод ще немає. Без згоди родичі бачать лише факт і дату візиту.</p>}
        {active.map(({ c, rel, who: by }) => (
          <div key={c.id} className="citem">
            <div><b>{KIND[c.kind]}</b>{c.kind === "family" && rel ? `: ${rel}, ${ACCESS_LEVELS[c.level!].toLowerCase()}` : ""}</div>
            <div className="muted">{dateTime(c.givenAt)} · {c.givenBy === "legal_rep" ? `законний представник ${c.repName}` : "пацієнт"} · {c.method === "signature" ? "підпис на екрані" : "паперовий бланк"}{by ? ` · оформив(-ла) ${by}` : ""}</div>
            {c.note && <div className="muted">{c.note}</div>}
            {/* eslint-disable-next-line @next/next/no-img-element -- підпис зберігається як data URL */}
            {c.signature && <img src={c.signature} alt="Підпис" className="sig-img" />}
            <form action={revokeConsent}><input type="hidden" name="id" value={c.id} /><button className="link">Відкликати</button></form>
          </div>))}
      </section>

      <h2 style={{ margin: "18px 0 0" }}>Оформити згоду</h2>
      <ConsentForm patientId={pid} patientName={p.fullName} relatives={rels.map(({ id, name, relation }) => ({ id, name, relation }))} />

      {list.some((x) => x.c.revokedAt) && (
        <details className="info"><summary>Історія (замінені й відкликані)</summary>
          {list.filter((x) => x.c.revokedAt).map(({ c, rel }) => (
            <p key={c.id} className="muted">{KIND[c.kind]}{rel ? ` · ${rel}` : ""}{c.level ? ` · ${ACCESS_LEVELS[c.level].toLowerCase()}` : ""}: {dateTime(c.givenAt)} — відкликано {dateTime(c.revokedAt!)}</p>))}
        </details>
      )}
    </>
  );
}
