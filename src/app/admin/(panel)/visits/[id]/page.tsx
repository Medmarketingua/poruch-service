import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import Flash from "@/components/admin/Flash";
import VisitForm from "@/components/admin/VisitForm";
import { assertPatientAccess, reviewVisit } from "@/app/admin/care-actions";

export default async function VisitPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const [row] = await db.select({ v: s.visits, patient: s.patients.fullName }).from(s.visits)
    .innerJoin(s.patients, eq(s.patients.id, s.visits.patientId)).where(eq(s.visits.id, id));
  if (!row) notFound();
  await assertPatientAccess(me, row.v.patientId);
  const v = row.v;
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Візит · {row.patient}</h1><Link className="btn ghost sm" href={`/admin/patients/${v.patientId}`}>← До картки</Link></div>
      {me.role !== "nurse" && (
        <form className="card form" action={reviewVisit}>
          <input type="hidden" name="id" value={id} />
          <label className="w">Коментар лікаря <span className="hint">видно родичам у звіті</span>
            <textarea name="doctorComment" rows={3} defaultValue={v.doctorComment} /></label>
          <div className="acts"><button className="btn blue sm">Позначити переглянутим</button>
            {v.doctorReviewedAt && <span className="hint">Переглянуто {dateTime(v.doctorReviewedAt)}</span>}</div>
        </form>
      )}
      <VisitForm id={String(id)} patientId={v.patientId} v={v} />
    </>
  );
}
