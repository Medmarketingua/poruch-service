import { timingSafeEqual } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { CODE_TTL_MS, sendTg, webhookSecret } from "@/lib/telegram";

export const dynamic = "force-dynamic";

type Update = { message?: { text?: string; chat: { id: number; type: string } } };

const HELP = "Це бот служби медичного патронажу «Поруч». Він лише надсилає сповіщення. " +
  "Щоб підключити сповіщення, натисніть «Підключити Telegram» у кабінеті на сайті. Вимкнути: /stop";

function okSecret(got: string | null) {
  const want = Buffer.from(webhookSecret());
  const g = Buffer.from(got ?? "");
  return g.length === want.length && timingSafeEqual(g, want);
}

export async function POST(req: Request) {
  if (!okSecret(req.headers.get("x-telegram-bot-api-secret-token"))) return new Response("forbidden", { status: 403 });
  const u = (await req.json().catch(() => ({}))) as Update;
  const msg = u.message;
  if (!msg?.text || msg.chat.type !== "private") return Response.json({ ok: true });
  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const db = await getDb();
  const fresh = new Date(Date.now() - CODE_TTL_MS);

  const start = /^\/start\s+([rs])_([A-Za-z0-9_-]{10,64})$/.exec(text);
  if (start) {
    const [, kind, code] = start;
    if (kind === "r") {
      const [r] = await db.update(s.relatives).set({ tgChatId: chatId, tgCode: null, tgCodeAt: null })
        .where(and(eq(s.relatives.tgCode, code), gt(s.relatives.tgCodeAt, fresh), eq(s.relatives.active, true)))
        .returning({ name: s.relatives.name });
      await sendTg(chatId, r
        ? `${r.name}, сповіщення підключено. Ви отримуватимете повідомлення про нові звіти після візитів і відповіді медсестри та лікаря. Вимкнути: /stop`
        : "Посилання застаріло. Відкрийте кабінет на сайті й натисніть «Підключити Telegram» ще раз.");
    } else {
      const [st] = await db.update(s.users).set({ tgChatId: chatId, tgCode: null, tgCodeAt: null })
        .where(and(eq(s.users.tgCode, code), gt(s.users.tgCodeAt, fresh), eq(s.users.active, true)))
        .returning({ name: s.users.name });
      await sendTg(chatId, st
        ? `${st.name}, робочі сповіщення підключено: нові повідомлення родин ваших пацієнтів. Вимкнути: /stop`
        : "Посилання застаріло. Відкрийте адмінку й натисніть «Підключити Telegram» ще раз.");
    }
    return Response.json({ ok: true });
  }
  if (text === "/stop") {
    await db.update(s.relatives).set({ tgChatId: null }).where(eq(s.relatives.tgChatId, chatId));
    await db.update(s.users).set({ tgChatId: null }).where(eq(s.users.tgChatId, chatId));
    await sendTg(chatId, "Сповіщення вимкнено. Увімкнути знову можна в кабінеті на сайті.");
    return Response.json({ ok: true });
  }
  await sendTg(chatId, HELP);
  return Response.json({ ok: true });
}
