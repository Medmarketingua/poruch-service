import "@/app/chat.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { loadThread, markRead } from "@/lib/chat";
import { assertPatientAccess } from "@/app/admin/care-actions";
import { sendStaffMessage } from "@/app/actions/chat";
import Chat from "@/components/Chat";
import { ACCESS_LEVELS } from "@/lib/family-auth";

export default async function StaffChat({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  await assertPatientAccess(me, id);
  const db = await getDb();
  const [p] = await db.select({ fullName: s.patients.fullName }).from(s.patients).where(eq(s.patients.id, id));
  if (!p) notFound();
  await markRead(id, "staff");
  const rels = await db.select({ name: s.relatives.name, level: s.patientRelatives.accessLevel }).from(s.patientRelatives)
    .innerJoin(s.relatives, eq(s.relatives.id, s.patientRelatives.relativeId)).where(eq(s.patientRelatives.patientId, id));
  const messages = await loadThread(id, { staffId: me.userId });
  return (
    <>
      <p style={{ margin: 0 }}><Link href={`/admin/patients/${id}`}>← {p.fullName}</Link></p>
      <h1>Чат з родиною</h1>
      <p className="hint">Родичі бачать ваше ім&apos;я та роль. Не пишіть тут службових нотаток.</p>
      {rels.some((r) => r.level !== "full") && (
        <p className="hint" style={{ color: "#8a1f23" }}>Згода пацієнта: {rels.map((r) => `${r.name} — ${ACCESS_LEVELS[r.level].toLowerCase()}`).join("; ")}. Не пишіть у чаті подробиць понад цю згоду.</p>
      )}
      <div className="card">
        <Chat patientId={id} messages={messages} action={sendStaffMessage} placeholder="Відповідь родині" />
      </div>
    </>
  );
}
