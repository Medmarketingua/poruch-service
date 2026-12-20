import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { assertPatientAccess } from "@/app/admin/care-actions";
import MobileVisit from "@/components/admin/MobileVisitClient";

export default async function MobileVisitPage({ params, searchParams }: { params: Promise<{ pid: string }>; searchParams: Promise<{ task?: string }> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const pid = Number((await params).pid);
  if (!Number.isInteger(pid)) notFound();
  await assertPatientAccess(me, pid);
  const db = await getDb();
  const [p] = await db.select().from(s.patients).where(eq(s.patients.id, pid));
  if (!p) notFound();
  const [last] = await db.select().from(s.visits).where(eq(s.visits.patientId, pid)).orderBy(desc(s.visits.startedAt)).limit(1);
  const [{ consents }] = await db.select({ consents: sql<number>`count(*)::int` }).from(s.consents)
    .where(and(eq(s.consents.patientId, pid), isNull(s.consents.revokedAt)));
  const taskId = Number((await searchParams).task) || null;
  const tm = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(p.bpTarget);
  return (
    <>
      <p className="back"><Link href="/admin/m">← Усі пацієнти</Link></p>
      <h1>{p.fullName}</h1>
      <div className="muted">{[p.address, p.area].filter(Boolean).join(", ")}</div>
      {p.phone && <a className="call" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>📞 {p.phone}</a>}
      <Link className="consent-link" href={`/admin/m/consent/${pid}`}>Згоди пацієнта{consents === 0 ? " — ще не оформлено" : ""}</Link>
      <details className="info">
        <summary>Ліки, план догляду, минулий візит</summary>
        {p.medications && <><h3>Ліки</h3><p className="pre">{p.medications}</p></>}
        {p.carePlan && <><h3>План догляду</h3><p className="pre">{p.carePlan}</p></>}
        {p.diagnoses && <><h3>Діагнози</h3><p className="pre">{p.diagnoses}</p></>}
        {last && <><h3>Минулий візит</h3><p className="pre">{[
          last.bpSys && last.bpDia ? `Тиск ${last.bpSys}/${last.bpDia}` : "", last.pulse ? `пульс ${last.pulse}` : "",
          last.glucose != null ? `цукор ${last.glucose}` : "",
        ].filter(Boolean).join(", ")}{last.familyAction ? `\nРодині: ${last.familyAction}` : ""}</p></>}
      </details>
      <MobileVisit patientId={pid} taskId={taskId} target={tm ? { sys: +tm[1], dia: +tm[2] } : null}
        last={last ? { bpSys: last.bpSys, bpDia: last.bpDia, pulse: last.pulse, weight: last.weight } : null} />
    </>
  );
}
