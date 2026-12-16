"use client";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { ChatMessage } from "@/lib/chat";
import type { ChatState } from "@/app/actions/chat";

type Props = {
  patientId: number;
  messages: ChatMessage[];
  action: (prev: ChatState, fd: FormData) => Promise<ChatState>;
  placeholder?: string;
  empty?: string;
};

const fmt = new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function Chat({ patientId, messages, action, placeholder, empty }: Props) {
  const [state, send, pending] = useActionState(action, {});
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);

  // Нові повідомлення підтягуються самі кожні 15 секунд, поки сторінка відкрита.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 15_000);
    return () => clearInterval(t);
  }, [router]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  return (
    <div className="chat">
      <div className="chat-list" aria-live="polite">
        {messages.length === 0 && <p className="chat-empty">{empty ?? "Повідомлень ще немає."}</p>}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.mine ? "mine" : ""}`}>
            <div className="msg-head">{m.mine ? "Ви" : m.author} · {fmt.format(new Date(m.createdAt))}</div>
            <div className="msg-body">{m.body}</div>
            {m.mine && <div className="msg-read">{m.read ? "Прочитано" : "Надіслано"}</div>}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form action={send} className="chat-form" key={state.sent ?? 0}>
        <input type="hidden" name="patientId" value={patientId} />
        <textarea name="body" rows={3} maxLength={4000} required defaultValue={state.draft ?? ""}
          placeholder={placeholder ?? "Ваше повідомлення"}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit(); }} />
        {state.error && <p className="chat-err" role="alert">{state.error}</p>}
        <button disabled={pending}>{pending ? "Надсилаю…" : "Надіслати"}</button>
      </form>
    </div>
  );
}
