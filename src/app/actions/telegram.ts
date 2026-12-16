"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { requireRelative } from "@/lib/family-auth";
import { audit } from "@/lib/audit";
import { baseUrl, botUsername, newLinkCode, tg, webhookSecret } from "@/lib/telegram";

/* Родич */
export async function familyTgLink() {
  const me = await requireRelative();
  const bot = await botUsername();
  if (!bot) redirect("/cabinet/notifications?error=1");
  const code = newLinkCode();
  const db = await getDb();
  await db.update(s.relatives).set({ tgCode: code, tgCodeAt: new Date() }).where(eq(s.relatives.id, me.relativeId));
  redirect(`https://t.me/${bot}?start=r_${code}`);
}
export async function familyTgUnlink() {
  const me = await requireRelative();
  const db = await getDb();
  const [r] = await db.select({ chat: s.relatives.tgChatId }).from(s.relatives).where(eq(s.relatives.id, me.relativeId));
  await db.update(s.relatives).set({ tgChatId: null }).where(eq(s.relatives.id, me.relativeId));
  if (r?.chat) await tg("sendMessage", { chat_id: r.chat, text: "Сповіщення вимкнено в кабінеті." });
  redirect("/cabinet/notifications");
}

/* Персонал */
export async function staffTgLink() {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const bot = await botUsername();
  if (!bot) redirect("/admin/telegram?error=" + encodeURIComponent("Бот недоступний: перевірте TELEGRAM_BOT_TOKEN"));
  const code = newLinkCode();
  const db = await getDb();
  await db.update(s.users).set({ tgCode: code, tgCodeAt: new Date() }).where(eq(s.users.id, me.userId));
  redirect(`https://t.me/${bot}?start=s_${code}`);
}
export async function staffTgUnlink() {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  await db.update(s.users).set({ tgChatId: null }).where(eq(s.users.id, me.userId));
  redirect("/admin/telegram?saved=1");
}

/** Реєструє вебхук бота на цей сайт (робиться один раз після додавання токена). */
export async function setupWebhook() {
  const me = await requireUser(["admin"]);
  const base = await baseUrl();
  if (!base.startsWith("https://")) redirect("/admin/telegram?error=" + encodeURIComponent("Потрібна https-адреса сайту"));
  const ok = await tg<boolean>("setWebhook", {
    url: `${base}/api/telegram`, secret_token: webhookSecret(), allowed_updates: ["message"], drop_pending_updates: true,
  });
  await audit(me.userId, "setup", "telegram_webhook");
  redirect(ok ? "/admin/telegram?saved=1" : "/admin/telegram?error=" + encodeURIComponent("Telegram не прийняв вебхук, див. логи"));
}
