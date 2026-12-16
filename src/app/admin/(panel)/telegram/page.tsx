import { eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { botUsername, tg, tgEnabled } from "@/lib/telegram";
import Flash from "@/components/admin/Flash";
import { setupWebhook, staffTgLink, staffTgUnlink } from "@/app/actions/telegram";

type WebhookInfo = { url: string; pending_update_count: number; last_error_message?: string };

export default async function TelegramPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  const [u] = await db.select({ chat: s.users.tgChatId }).from(s.users).where(eq(s.users.id, me.userId));
  const enabled = tgEnabled();
  const bot = enabled ? await botUsername() : null;
  const info = enabled && me.role === "admin" ? await tg<WebhookInfo>("getWebhookInfo") : null;
  return (
    <>
      <Flash searchParams={searchParams} />
      <h1>Telegram-сповіщення</h1>
      {!enabled ? (
        <div className="card"><p>Бот ще не підключений. Адміністратор має додати змінну <code>TELEGRAM_BOT_TOKEN</code> у Netlify (Project configuration → Environment variables, позначити як секрет) і перезапустити деплой.</p></div>
      ) : (
        <>
          <div className="card">
            <h2 style={{ fontSize: 18 }}>Мої сповіщення</h2>
            <p className="hint">Бот повідомить, коли родина ваших пацієнтів напише в чат. Текст повідомлення в Telegram не передається, лише посилання.</p>
            {u?.chat ? (
              <form action={staffTgUnlink} className="inline"><b>Підключено ✓</b><button className="btn ghost sm">Вимкнути</button></form>
            ) : (
              <form action={staffTgLink}><button className="btn blue sm">Підключити мій Telegram</button></form>
            )}
          </div>
          {me.role === "admin" && (
            <div className="card">
              <h2 style={{ fontSize: 18 }}>Бот служби</h2>
              <dl className="kv">
                <dt>Бот</dt><dd>{bot ? `@${bot}` : "не відповідає (перевірте токен)"}</dd>
                <dt>Вебхук</dt><dd>{info?.url ? info.url : "не налаштовано"}</dd>
                {info?.last_error_message ? <><dt>Остання помилка</dt><dd>{info.last_error_message}</dd></> : null}
                <dt>Службовий чат заявок</dt><dd>{process.env.TELEGRAM_CHAT_ID ? "задано" : "не задано (TELEGRAM_CHAT_ID)"}</dd>
              </dl>
              <form action={setupWebhook}><button className="btn ghost sm">{info?.url ? "Оновити вебхук" : "Налаштувати вебхук"}</button></form>
              <p className="hint">Вебхук потрібен один раз: через нього бот дізнається, хто натиснув «Підключити».</p>
            </div>
          )}
        </>
      )}
    </>
  );
}
