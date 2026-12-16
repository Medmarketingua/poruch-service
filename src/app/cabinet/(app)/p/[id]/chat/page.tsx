import "@/app/chat.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { canSeePatient, requireRelative } from "@/lib/family-auth";
import { loadThread, markRead } from "@/lib/chat";
import { sendFamilyMessage } from "@/app/actions/chat";
import Chat from "@/components/Chat";

export default async function FamilyChat({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRelative();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || !(await canSeePatient(me.relativeId, id))) notFound();
  const db = await getDb();
  const [p] = await db.select({ fullName: s.patients.fullName }).from(s.patients).where(eq(s.patients.id, id));
  await markRead(id, "family");
  const messages = await loadThread(id, { relativeId: me.relativeId });
  return (
    <>
      <p style={{ margin: 0 }}><Link href={`/cabinet/p/${id}`}>← {p.fullName}</Link></p>
      <h1>Чат зі службою</h1>
      <p className="sub">Пишіть медсестрі та лікарю. Відповідаємо в робочий час, зазвичай протягом кількох годин.</p>
      <div className="box">
        <Chat patientId={id} messages={messages} action={sendFamilyMessage}
          placeholder="Наприклад: мама скаржиться на головний біль зранку"
          empty="Тут буде ваше листування з медсестрою та лікарем. Напишіть перше повідомлення." />
      </div>
      <div className="e103">Якщо стан різко погіршився, не чекайте відповіді в чаті: телефонуйте 103.</div>
    </>
  );
}
