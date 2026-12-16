import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { staffByRole } from "@/lib/staff";
import Flash from "@/components/admin/Flash";
import PatientForm from "@/components/admin/PatientForm";

export default async function EditPatient({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin", "doctor"]);
  const id = Number((await params).id);
  const db = await getDb();
  const [p] = await db.select().from(s.patients).where(eq(s.patients.id, id));
  if (!p) notFound();
  const [packages, nurses, doctors] = await Promise.all([
    db.select({ id: s.packages.id, name: s.packages.name }).from(s.packages).orderBy(asc(s.packages.sort)),
    staffByRole("nurse"), staffByRole("doctor"),
  ]);
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>{p.fullName}</h1><Link className="btn ghost sm" href={`/admin/patients/${id}`}>← До картки</Link></div>
      <PatientForm id={String(id)} p={p} packages={packages} nurses={nurses} doctors={doctors} />
    </>
  );
}
