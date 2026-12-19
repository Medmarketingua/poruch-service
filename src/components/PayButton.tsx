"use client";
import { useState } from "react";
import { startPayment } from "@/app/actions/pay";

const CHECKOUT = "https://www.liqpay.ua/api/3/checkout";

export default function PayButton({ patientId, kind, children, primary }: { patientId: number; kind: "subscription" | "month"; children: React.ReactNode; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    try {
      const r = await startPayment(patientId, kind);
      if (r.error || !r.data || !r.signature) { setErr(r.error ?? "Не вдалося створити платіж"); setBusy(false); return; }
      // Переходимо на захищену сторінку LiqPay звичайною POST-формою.
      const f = document.createElement("form");
      f.method = "POST"; f.action = CHECKOUT; f.acceptCharset = "utf-8";
      for (const [k, v] of Object.entries({ data: r.data, signature: r.signature })) {
        const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.appendChild(i);
      }
      document.body.appendChild(f); f.submit();
    } catch {
      setErr("Немає зв'язку. Спробуйте ще раз."); setBusy(false);
    }
  }
  return (
    <div>
      <button className={`btn ${primary ? "blue" : "ghost"}`} disabled={busy} onClick={go}>{busy ? "Переходимо до оплати…" : children}</button>
      {err && <p role="alert" style={{ color: "var(--red)", margin: "6px 0 0" }}>{err}</p>}
    </div>
  );
}
