import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireRelative } from "@/lib/family-auth";
import { tgEnabled } from "@/lib/telegram";
import { familyTgLink, familyTgUnlink } from "@/app/actions/telegram";

export default async function Notifications({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireRelative();
  const sp = await searchParams;
  const db = await getDb();
  const [r] = await db.select({ chat: s.relatives.tgChatId }).from(s.relatives).where(eq(s.relatives.id, me.relativeId));
  return (
    <>
      <h1>Сповіщення</h1>
      <p className="sub">Дізнавайтеся одразу, коли медсестра надіслала звіт або служба відповіла в чаті.</p>
      <div className="box">
        <h2>Telegram</h2>
        {!tgEnabled() ? <p>Сповіщення в Telegram скоро з&apos;являться.</p> : r?.chat ? (
          <form action={familyTgUnlink} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <b style={{ color: "var(--green)" }}>Підключено ✓</b>
            <button className="btn ghost">Вимкнути</button>
          </form>
        ) : (
          <>
            <p>Натисніть кнопку, відкриється Telegram. Там натисніть «Start» («Почати»), і бот підтвердить підключення.</p>
            {sp.error && <p style={{ color: "var(--red)" }} role="alert">Бот тимчасово недоступний. Спробуйте пізніше.</p>}
            <form action={familyTgLink}><button className="btn blue">Підключити Telegram</button></form>
          </>
        )}
        <p className="note" style={{ marginTop: 12 }}>У Telegram ми надсилаємо лише короткий статус і посилання. Показники, ліки й листування залишаються в кабінеті.</p>
      </div>
    </>
  );
}
