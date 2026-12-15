import "server-only";

/**
 * Сповіщення про нову заявку в Telegram (необов'язково).
 * Навмисно без імені, контактів і стану здоров'я: лише номер заявки й посилання.
 */
export async function notifyNewLead(id: number) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  const base = process.env.PUBLIC_URL ?? "";
  const text = `Нова заявка №${id}${base ? `\n${base}/admin/leads/${id}` : ""}`;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (e) {
    console.error("telegram notify failed", e);
  }
}
