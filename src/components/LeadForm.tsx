"use client";
import Link from "next/link";
import { useActionState } from "react";
import { submitLead, type LeadState } from "@/app/actions/lead";

type Pkg = { id: number; name: string };

const AREAS = ["Позняки", "Осокорки", "Харківський масив", "Бортничі", "Інша частина Дарницького", "Не знаю / інший район"];
const RELATIONS = ["Мама", "Тато", "Бабуся чи дідусь", "Інше", "Заявку залишаю для себе"];

export default function LeadForm({ packages, defaultPackageId }: { packages: Pkg[]; defaultPackageId?: number }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(submitLead, { ok: false });

  if (state.ok) {
    return (
      <div className="done" role="status">
        <h3>Дякуємо, заявку отримано</h3>
        <p>Ми зв&apos;яжемося з вами в месенджері протягом робочого дня, відповімо на запитання й домовимося про перший огляд лікаря.</p>
      </div>
    );
  }
  const e = state.errors ?? {};
  const v = state.values ?? {};
  return (
    <form className="lead" action={action} noValidate key={JSON.stringify(v)}>
      <label>Ваше ім&apos;я<input name="name" required autoComplete="name" defaultValue={v.name} aria-invalid={!!e.name} />{e.name && <span className="err">{e.name}</span>}</label>
      <label>Країна, де ви живете<input name="country" autoComplete="country-name" defaultValue={v.country} /></label>
      <label>Телефон або нік у Telegram / Viber<input name="contact" required defaultValue={v.contact} aria-invalid={!!e.contact} />{e.contact && <span className="err">{e.contact}</span>}</label>
      <label>Ким вам доводиться пацієнт
        <select name="relation" defaultValue={v.relation ?? RELATIONS[0]}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
      <label>Де живе пацієнт
        <select name="area" defaultValue={v.area ?? AREAS[0]}>{AREAS.map((r) => <option key={r}>{r}</option>)}</select></label>
      <label>Пакет
        <select name="packageId" defaultValue={v.packageId ?? (defaultPackageId ? String(defaultPackageId) : "")}>
          <option value="">Поки не знаю</option>
          {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
      <label className="w">Що важливо знати про здоров&apos;я й побут
        <textarea name="note" defaultValue={v.note} placeholder="Наприклад: гіпертонія, живе сама на 5 поверсі, забуває про таблетки" /></label>
      <label className="sr" aria-hidden="true">Не заповнюйте<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <label className="chk w"><input type="checkbox" name="consent" defaultChecked={v.consent === "on"} />
        <span>Погоджуюсь на <Link href="/privacy" target="_blank">обробку персональних даних</Link> для зв&apos;язку щодо заявки</span></label>
      {e.consent && <span className="err w">{e.consent}</span>}
      <button className="btn blue w" type="submit" disabled={pending}>{pending ? "Надсилаємо…" : "Надіслати заявку"}</button>
    </form>
  );
}
