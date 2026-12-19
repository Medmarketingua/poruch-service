"use client";
import { startTransition, useActionState, useState } from "react";
import { saveConsent } from "@/app/admin/consent-actions";
import SignaturePad from "./SignaturePad";

type Rel = { id: number; name: string; relation: string };

const KINDS = {
  family: "Доступ родича до відомостей про здоров'я",
  pd: "Обробка персональних даних",
  intervention: "Інформована згода на медичні втручання",
  proxy: "Довірена особа",
} as const;
type Kind = keyof typeof KINDS;

const LEVELS = [
  { v: "visit", t: "Лише факт і дата візиту", d: "Родич бачить, коли був візит і хто приходив. Без показників і самопочуття." },
  { v: "summary", t: "Самопочуття й показники", d: "Тиск, пульс, цукор, що зроблено, самопочуття, прохання до родини. Без діагнозів і ліків." },
  { v: "full", t: "Повний звіт", d: "Усе, включно з діагнозами, ліками, планом догляду й коментарями лікаря." },
];

export default function ConsentForm({ patientId, patientName, relatives }: { patientId: number; patientName: string; relatives: Rel[] }) {
  const [state, action, pending] = useActionState(saveConsent, {});
  const [kind, setKind] = useState<Kind>(relatives.length ? "family" : "pd");
  const [givenBy, setGivenBy] = useState<"patient" | "legal_rep">("patient");
  const [method, setMethod] = useState<"signature" | "paper">("signature");
  const [level, setLevel] = useState("summary");
  const [rel, setRel] = useState(relatives[0]?.id ?? 0);
  const relName = relatives.find((r) => r.id === rel)?.name ?? "";

  const text = kind === "family"
    ? `Я, ${patientName}, дозволяю службі «Поруч» передавати родичу ${relName || "…"} відомості про мій стан здоров'я в обсязі: «${LEVELS.find((l) => l.v === level)?.t}». Я можу відкликати цю згоду будь-коли, сказавши про це медсестрі або лікарю.`
    : kind === "pd" ? `Я, ${patientName}, даю згоду на обробку моїх персональних даних, у тому числі відомостей про здоров'я, службою «Поруч» для надання медичного патронажу.`
    : kind === "intervention" ? `Я, ${patientName}, ознайомлений(-а) з планом догляду, можливими ризиками й альтернативами та даю згоду на медичні втручання в межах плану догляду.`
    : `Я, ${patientName}, призначаю довірену особу, яка може представляти мої інтереси перед службою «Поруч» (ПІБ і контакти — у примітці).`;

  return (
    // Без автоматичного скидання форми: після помилки введене (родич, рівень, підпис) лишається.
    <form className="mv consent-form" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      <input type="hidden" name="patientId" value={patientId} />
      <section>
        <h2>Вид згоди</h2>
        <div className="radios">{(Object.keys(KINDS) as Kind[]).map((k) => (
          <label key={k} className={kind === k ? "on" : ""}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)}
            disabled={k === "family" && !relatives.length} /> {KINDS[k]}</label>))}
        </div>
        {kind === "family" && !relatives.length && <p className="hint">Спершу адміністратор має прив&apos;язати родича до пацієнта.</p>}
      </section>

      {kind === "family" && relatives.length > 0 && (
        <section>
          <h2>Кому і що можна показувати</h2>
          <label>Родич
            <select name="relativeId" value={rel} onChange={(e) => setRel(Number(e.target.value))}>
              {relatives.map((r) => <option key={r.id} value={r.id}>{r.name}{r.relation ? ` (${r.relation})` : ""}</option>)}
            </select></label>
          <div className="radios">{LEVELS.map((l) => (
            <label key={l.v} className={level === l.v ? "on" : ""}><input type="radio" name="level" value={l.v} checked={level === l.v} onChange={() => setLevel(l.v)} />
              <span><b>{l.t}</b><small>{l.d}</small></span></label>))}
          </div>
        </section>
      )}

      <section>
        <h2>Хто дає згоду</h2>
        <div className="radios row">
          <label className={givenBy === "patient" ? "on" : ""}><input type="radio" name="givenBy" value="patient" checked={givenBy === "patient"} onChange={() => setGivenBy("patient")} /> Пацієнт</label>
          <label className={givenBy === "legal_rep" ? "on" : ""}><input type="radio" name="givenBy" value="legal_rep" checked={givenBy === "legal_rep"} onChange={() => setGivenBy("legal_rep")} /> Законний представник</label>
        </div>
        {givenBy === "legal_rep" && <label>ПІБ законного представника<input name="repName" required /></label>}
      </section>

      <section>
        <h2>Текст згоди</h2>
        <p className="consent-text">{text}</p>
        <p className="hint">Прочитайте текст пацієнту вголос і переконайтеся, що він зрозумів.</p>
      </section>

      <section>
        <h2>Підтвердження</h2>
        <div className="radios row">
          <label className={method === "signature" ? "on" : ""}><input type="radio" name="method" value="signature" checked={method === "signature"} onChange={() => setMethod("signature")} /> Підпис на екрані</label>
          <label className={method === "paper" ? "on" : ""}><input type="radio" name="method" value="paper" checked={method === "paper"} onChange={() => setMethod("paper")} /> Паперовий бланк</label>
        </div>
        {method === "signature" && <SignaturePad name="signature" />}
        <label>{method === "paper" || givenBy === "legal_rep" ? "Примітка (обов'язково)" : "Примітка"}
          <textarea name="note" rows={2} placeholder={givenBy === "legal_rep" ? "Документ про повноваження: рішення суду №…, скан у справі" : method === "paper" ? "Бланк підписано, зберігається у справі №…" : ""} /></label>
      </section>

      {state.error && <p className="err" role="alert">{state.error}</p>}
      <button className="big" disabled={pending}>{pending ? "Зберігаю…" : "Зберегти згоду"}</button>
    </form>
  );
}
