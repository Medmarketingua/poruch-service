import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";

const API = () => process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org";
export const tgEnabled = () => !!process.env.TELEGRAM_BOT_TOKEN;

/** Виклик Bot API. Помилки не ламають основну дію: лише лог. */
export async function tg<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<T | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`${API()}/bot${token}/${method}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(6000),
    });
    const j = await r.json() as { ok: boolean; result?: T; description?: string };
    if (!j.ok) { console.error("telegram", method, j.description); return null; }
    return j.result ?? null;
  } catch (e) {
    console.error("telegram", method, e);
    return null;
  }
}

export async function sendTg(chatId: string | null | undefined, text: string, link?: { url: string; label: string }) {
  if (!chatId) return;
  await tg("sendMessage", {
    chat_id: chatId, text, link_preview_options: { is_disabled: true },
    ...(link && link.url.startsWith("https://") ? { reply_markup: { inline_keyboard: [[{ text: link.label, url: link.url }]] } } : {}),
  });
}

let botName: string | null = null;
export async function botUsername() {
  if (botName) return botName;
  const me = await tg<{ username: string }>("getMe");
  botName = me?.username ?? null;
  return botName;
}

/** Секрет вебхука виводиться з SESSION_SECRET, окремо задавати не треба. */
export function webhookSecret() {
  return createHash("sha256").update(`tg-webhook:${process.env.SESSION_SECRET ?? "dev"}`).digest("hex").slice(0, 48);
}

export function newLinkCode() {
  return randomBytes(18).toString("base64url");
}
export const CODE_TTL_MS = 60 * 60 * 1000;

/** Адреса сайту для посилань: PUBLIC_URL, змінна Netlify URL або поточний запит. */
export async function baseUrl() {
  const env = process.env.PUBLIC_URL || process.env.URL;
  if (env) return env.replace(/\/$/, "");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  } catch { /* поза запитом */ }
  return "";
}
