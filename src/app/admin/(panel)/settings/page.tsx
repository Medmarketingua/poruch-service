import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import Flash from "@/components/admin/Flash";
import { saveSettings } from "../../actions";

const FIELDS: { key: string; label: string; long?: boolean; hint?: string }[] = [
  { key: "brand", label: "Назва служби" },
  { key: "brand_note", label: "Підпис біля логотипа" },
  { key: "hero_title", label: "Заголовок першого екрана", long: true },
  { key: "hero_lead", label: "Текст першого екрана", long: true },
  { key: "phone", label: "Телефон" },
  { key: "messenger", label: "Telegram / Viber" },
  { key: "email", label: "Email" },
  { key: "address", label: "Адреса" },
  { key: "license", label: "Ліцензія (рядок у футері)" },
  { key: "doctor_name", label: "Лікар служби (ПІБ)" },
  { key: "doctor_about", label: "Про лікаря", long: true },
  { key: "hours_visits", label: "Години візитів" },
  { key: "hours_contact", label: "Години зв'язку" },
  { key: "areas", label: "Райони обслуговування", hint: "через кому" },
  { key: "plan_base", label: "Точка виїзду для маршрутів", hint: "координати бази: широта, довгота (напр. 50.4053, 30.6386)" },
  { key: "prices_note", label: "Примітка під цінами", long: true, hint: "порожньо — не показувати" },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireUser(["admin"]);
  const st = await getSettings();
  return (
    <>
      <Flash searchParams={searchParams} />
      <div className="bar"><h1>Налаштування сайту</h1></div>
      <form className="card form" action={saveSettings}>
        {FIELDS.map((f) => (
          <label key={f.key} className={f.long ? "w" : ""}>{f.label}{f.hint && <span className="hint"> {f.hint}</span>}
            {f.long ? <textarea name={`s_${f.key}`} rows={2} defaultValue={st[f.key] ?? ""} /> : <input name={`s_${f.key}`} defaultValue={st[f.key] ?? ""} />}
          </label>
        ))}
        <div className="acts"><button className="btn blue">Зберегти</button></div>
      </form>
    </>
  );
}
