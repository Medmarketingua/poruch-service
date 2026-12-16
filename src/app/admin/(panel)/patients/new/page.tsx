import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { staffByRole } from "@/lib/staff";
import Flash from "@/components/admin/Flash";
import PatientForm from "@/components/admin/PatientForm";

export default async function NewPatient({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin", "doctor"]);
  const sp = await searchParams;
  const db = await getDb();
  const leadId = Number(sp.lead) || undefined;
  const [lead] = leadId ? await db.select().from(s.leads).where(eq(s.leads.id, leadId)) : [];
  const [packages, nurses, doctors] = await Promise.all([
    db.select({ id: s.packages.id, name: s.packages.name }).from(s.packages).orderBy(asc(s.packages.sort)),
    staffByRole("nurse"), staffByRole("doctor"),
  ]);
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Новий пацієнт</h1><Link className="btn ghost sm" href="/admin/patients">← До списку</Link></div>
      {lead && <div className="card">З заявки #{lead.id}: {lead.name} ({lead.relation}), {lead.contact}. {lead.note}<div className="hint">Після збереження додайте родича в картці пацієнта.</div></div>}
      <PatientForm id="new" packages={packages} nurses={nurses} doctors={doctors}
        p={{ leadId: lead?.id, area: lead?.area ?? "", packageId: lead?.packageId ?? null, diagnoses: "", internalNote: lead ? `Заявка #${lead.id}: ${lead.note}` : "" }} />
    </>
  );
}
