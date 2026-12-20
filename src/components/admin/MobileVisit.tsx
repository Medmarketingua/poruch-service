"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { saveMobileVisit } from "@/app/admin/care-actions";

type Status = "ok" | "attention" | "alert";
type Draft = {
  startedAt: string | null;
  bpSys: string; bpDia: string; pulse: string; spo2: string; glucose: string; temperature: string; weight: string;
  done: string[]; doneOther: string; wellbeing: string; medsNote: string; familyAction: string;
  status: Status | null; nextVisitAt: string; published: boolean;
};
type Props = {
  patientId: number;
  taskId?: number | null;
  target: { sys: number; dia: number } | null;
  last: { bpSys: number | null; bpDia: number | null; pulse: number | null; weight: number | null } | null;
};

const TASKS = [
  "Виміряно тиск і пульс", "Розкладено таблетницю", "Перевірено запас ліків", "Перевірено цукор",
  "Перев'язка", "Ін'єкція", "Допомога з гігієною", "Прогулянка / вправи", "Перевірено продукти й побут",
];
const EMPTY: Draft = {
  startedAt: null, bpSys: "", bpDia: "", pulse: "", spo2: "", glucose: "", temperature: "", weight: "",
  done: [], doneOther: "", wellbeing: "", medsNote: "", familyAction: "", status: null, nextVisitAt: "", published: true,
};
const LABEL: Record<Status, string> = { ok: "Стабільно", attention: "Потрібна увага", alert: "Тривога" };
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("uk-UA", { timeZone: "Europe/Kyiv", hour: "2-digit", minute: "2-digit" });

/** Пропозиція статусу за показниками. Остаточно обирає медсестра. */
function suggest(d: Draft, target: Props["target"]): { status: Status; why: string[] } {
  const sys = num(d.bpSys), dia = num(d.bpDia), spo2 = num(d.spo2), gl = num(d.glucose), t = num(d.temperature), pulse = num(d.pulse);
  const alert: string[] = [], att: string[] = [];
  if (sys != null && (sys >= 180 || sys < 90)) alert.push(`тиск ${sys}`); else if (dia != null && dia >= 110) alert.push(`нижній тиск ${dia}`);
  else if (sys != null && dia != null && target && (sys > target.sys || dia > target.dia)) att.push("тиск вище цілі");
  if (spo2 != null && spo2 < 90) alert.push(`SpO₂ ${spo2}%`); else if (spo2 != null && spo2 < 94) att.push(`SpO₂ ${spo2}%`);
  if (gl != null && (gl < 3.5 || gl > 15)) alert.push(`цукор ${gl}`); else if (gl != null && gl > 10) att.push(`цукор ${gl}`);
  if (t != null && t >= 38.5) alert.push(`температура ${t}`); else if (t != null && t >= 37.5) att.push(`температура ${t}`);
  if (pulse != null && (pulse > 120 || pulse < 45)) alert.push(`пульс ${pulse}`); else if (pulse != null && (pulse > 100 || pulse < 55)) att.push(`пульс ${pulse}`);
  if (alert.length) return { status: "alert", why: alert };
  if (att.length) return { status: "attention", why: att };
  return { status: "ok", why: [] };
}

function plusDays(days: number) {
  const d = new Date(Date.now() + days * 86400_000);
  const k = d.toLocaleString("sv-SE", { timeZone: "Europe/Kyiv" }).slice(0, 10);
  return `${k}T10:00`;
}

export default function MobileVisit({ patientId, taskId, target, last }: Props) {
  const key = `poruch:visit:${patientId}`;
  // Чернетка живе в телефоні: не пропаде, якщо зник зв'язок або закрилась вкладка.
  // Компонент рендериться лише в браузері (див. MobileVisitClient), тож localStorage доступний одразу.
  const [d, setD] = useState<Draft>(() => {
    try { const raw = localStorage.getItem(key); if (raw) return { ...EMPTY, ...JSON.parse(raw) }; } catch { /* пошкоджена чернетка */ }
    return EMPTY;
  });
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);

  useEffect(() => { if (!sent) localStorage.setItem(key, JSON.stringify(d)); }, [d, sent, key]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const sug = suggest(d, target);
  const status = d.status ?? sug.status;

  async function submit() {
    setErr(null);
    if (status === "alert" && !confirm("Статус «Тривога». Ви вже повідомили лікаря телефоном? Звіт буде надіслано.")) return;
    setSending(true);
    try {
      const done = [...d.done, ...d.doneOther.split("\n").map((x) => x.trim()).filter(Boolean)].join("\n");
      const r = await saveMobileVisit({
        patientId, taskId: taskId ?? null, startedAt: d.startedAt, status,
        bpSys: d.bpSys, bpDia: d.bpDia, pulse: d.pulse, spo2: d.spo2, glucose: d.glucose, temperature: d.temperature, weight: d.weight,
        done, wellbeing: d.wellbeing, medsNote: d.medsNote, familyAction: d.familyAction, nextVisitAt: d.nextVisitAt, published: d.published,
      });
      if (r.error) setErr(r.error);
      else { localStorage.removeItem(key); setSent(r.id ?? 0); window.scrollTo(0, 0); }
    } catch {
      setErr("Немає зв'язку. Чернетку збережено в телефоні, натисніть «Надіслати» ще раз, коли з'явиться інтернет.");
    } finally { setSending(false); }
  }

  if (sent != null) return (
    <div className="done-box">
      <b>Звіт надіслано ✓</b>
      <p>{d.published ? "Родина отримає сповіщення." : "Звіт прихований від родини."}</p>
      <Link className="big" href="/admin/m">До списку пацієнтів</Link>
      <Link href={`/admin/visits/${sent}`}>Переглянути звіт</Link>
    </div>
  );
  if (!d.startedAt) return (
    <button className="big start" onClick={() => set("startedAt", new Date().toISOString())}>Почати візит</button>
  );

  const vit = (k: "bpSys" | "bpDia" | "pulse" | "spo2" | "glucose" | "temperature" | "weight", label: string, mode: "numeric" | "decimal", hint?: string) => (
    <label>{label}<input inputMode={mode} value={d[k]} onChange={(e) => set(k, e.target.value.replace(/[^\d.,]/g, ""))} />{hint && <small>{hint}</small>}</label>
  );

  return (
    <div className="mv">
      <div className="started">Візит почато о {hhmm(d.startedAt)}
        <button className="link" onClick={() => { if (confirm("Скасувати візит і видалити чернетку?")) { localStorage.removeItem(key); setD(EMPTY); } }}>скасувати</button>
      </div>

      <section><h2>Показники</h2>
        <div className="bp">
          {vit("bpSys", "Тиск верхній", "numeric", last?.bpSys ? `минулого разу ${last.bpSys}` : target ? `ціль до ${target.sys}` : undefined)}
          {vit("bpDia", "Тиск нижній", "numeric", last?.bpDia ? `минулого разу ${last.bpDia}` : undefined)}
        </div>
        <div className="grid3">
          {vit("pulse", "Пульс", "numeric")}
          {vit("spo2", "SpO₂, %", "numeric")}
          {vit("glucose", "Цукор", "decimal")}
          {vit("temperature", "Температура", "decimal")}
          {vit("weight", "Вага, кг", "decimal", last?.weight ? `було ${last.weight}` : undefined)}
        </div>
      </section>

      <section><h2>Що зроблено</h2>
        <div className="chips">{TASKS.map((t) => {
          const on = d.done.includes(t);
          return <button key={t} type="button" aria-pressed={on} className={on ? "on" : ""}
            onClick={() => set("done", on ? d.done.filter((x) => x !== t) : [...d.done, t])}>{t}</button>;
        })}</div>
        <textarea rows={2} placeholder="Інше (кожен пункт з нового рядка)" value={d.doneOther} onChange={(e) => set("doneOther", e.target.value)} />
      </section>

      <section><h2>Самопочуття й побут</h2>
        <textarea rows={3} placeholder="Настрій, скарги, апетит, сон, чи є продукти" value={d.wellbeing} onChange={(e) => set("wellbeing", e.target.value)} />
        <h2>Ліки</h2>
        <textarea rows={2} placeholder="Запас, пропуски, потрібні рецепти" value={d.medsNote} onChange={(e) => set("medsNote", e.target.value)} />
        <h2>Що потрібно від родини</h2>
        <textarea rows={2} placeholder="Порожньо — «нічого, усе під контролем»" value={d.familyAction} onChange={(e) => set("familyAction", e.target.value)} />
      </section>

      <section><h2>Загальний стан</h2>
        {sug.why.length > 0 && <p className={`sug ${sug.status}`}>За показниками: {LABEL[sug.status]} ({sug.why.join(", ")})</p>}
        <div className="lights">{(["ok", "attention", "alert"] as Status[]).map((k) => (
          <button key={k} type="button" className={`${k} ${status === k ? "on" : ""}`} aria-pressed={status === k} onClick={() => set("status", k)}>{LABEL[k]}</button>
        ))}</div>
        {status === "alert" && <p className="sug alert">При тривозі спершу телефонуйте лікарю або 103, звіт потім.</p>}
      </section>

      <section><h2>Наступний візит</h2>
        <div className="chips">
          {[[3, "через 3 дні"], [7, "через тиждень"], [14, "через 2 тижні"]].map(([n, l]) => {
            const v = plusDays(n as number);
            return <button key={l} type="button" className={d.nextVisitAt.slice(0, 10) === v.slice(0, 10) ? "on" : ""} onClick={() => set("nextVisitAt", v)}>{l}</button>;
          })}
        </div>
        <input type="datetime-local" value={d.nextVisitAt} onChange={(e) => set("nextVisitAt", e.target.value)} />
        <label className="chk"><input type="checkbox" checked={d.published} onChange={(e) => set("published", e.target.checked)} /> Показати звіт родині</label>
      </section>

      {err && <p className="err" role="alert">{err}</p>}
      <div className="sticky">
        <button className={`big send ${status}`} disabled={sending} onClick={submit}>{sending ? "Надсилаю…" : "Завершити й надіслати звіт"}</button>
      </div>
    </div>
  );
}
