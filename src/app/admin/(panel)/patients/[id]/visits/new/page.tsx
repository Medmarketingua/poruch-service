import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import Flash from "@/components/admin/Flash";
import VisitForm from "@/components/admin/VisitForm";
import { assertPatientAccess } from "@/app/admin/care-actions";

export default async function NewVisit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number((await params).id);
  await assertPatientAccess(me, id);
  const db = await getDb();
  const [p] = await db.select({ fullName: s.patients.fullName }).from(s.patients).where(eq(s.patients.id, id));
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Звіт про візит · {p.fullName}</h1><Link className="btn ghost sm" href={`/admin/patients/${id}`}>← До картки</Link></div>
      <VisitForm id="new" patientId={id} v={{}} />
    </>
  );
}
