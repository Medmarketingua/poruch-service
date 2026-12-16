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

export default async function StaffChat({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  await assertPatientAccess(me, id);
  const db = await getDb();
  const [p] = await db.select({ fullName: s.patients.fullName }).from(s.patients).where(eq(s.patients.id, id));
  if (!p) notFound();
  await markRead(id, "staff");
  const messages = await loadThread(id, { staffId: me.userId });
  return (
    <>
      <p style={{ margin: 0 }}><Link href={`/admin/patients/${id}`}>← {p.fullName}</Link></p>
      <h1>Чат з родиною</h1>
      <p className="hint">Родичі бачать ваше ім&apos;я та роль. Не пишіть тут службових нотаток.</p>
      <div className="card">
        <Chat patientId={id} messages={messages} action={sendStaffMessage} placeholder="Відповідь родині" />
      </div>
    </>
  );
}
