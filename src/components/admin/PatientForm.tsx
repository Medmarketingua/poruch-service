import type { Patient } from "@/db/schema";
import { PATIENT_STATUSES } from "@/lib/format";
import { savePatient } from "@/app/admin/care-actions";
import GeoFields from "./GeoFields";

type Opt = { id: number; name: string };
type Init = Partial<Patient>;

export default function PatientForm({ id, p, packages, nurses, doctors }: { id: string; p: Init; packages: Opt[]; nurses: Opt[]; doctors: Opt[] }) {
  return (
    <form className="card form" action={savePatient}>
      <input type="hidden" name="id" value={id} />
      {p.leadId ? <input type="hidden" name="leadId" value={p.leadId} /> : null}
      <label>ПІБ пацієнта<input name="fullName" required defaultValue={p.fullName} /></label>
      <label>Рік народження<input name="birthYear" type="number" min={1900} defaultValue={p.birthYear ?? ""} /></label>
      <label className="w">Адреса<input name="address" defaultValue={p.address} placeholder="вул., будинок, квартира, поверх, код домофону" /></label>
      <label>Район<input name="area" defaultValue={p.area} /></label>
      <GeoFields lat={p.lat ?? null} lng={p.lng ?? null} />
      <label>Зручний час візиту для родини <span className="hint">порожньо — будь-коли</span>
        <span className="inl"><input type="time" name="windowFrom" defaultValue={p.windowFrom ?? ""} /> – <input type="time" name="windowTo" defaultValue={p.windowTo ?? ""} /></span></label>
      <label>Тривалість візиту медсестри, хв<input name="visitMinutes" type="number" min={10} max={480} step={5} defaultValue={p.visitMinutes ?? 45} /></label>
      <label>Телефон пацієнта<input name="phone" defaultValue={p.phone} /></label>
      <label>Пакет<select name="packageId" defaultValue={p.packageId ?? ""}><option value="">—</option>{packages.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <label>Статус<select name="status" defaultValue={p.status ?? "onboarding"}>{Object.entries(PATIENT_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Медсестра<select name="nurseId" defaultValue={p.nurseId ?? ""}><option value="">не призначено</option>{nurses.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <label>Лікар служби<select name="doctorId" defaultValue={p.doctorId ?? ""}><option value="">не призначено</option>{doctors.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <label className="w">Діагнози<textarea name="diagnoses" rows={2} defaultValue={p.diagnoses} /></label>
      <label className="w">Ліки та схема прийому <span className="hint">видно родичам</span><textarea name="medications" rows={4} defaultValue={p.medications} placeholder="Амлодипін 5 мг — 1 раз на день, вранці" /></label>
      <label className="w">План догляду <span className="hint">видно родичам</span><textarea name="carePlan" rows={4} defaultValue={p.carePlan} /></label>
      <label>Цільовий тиск <span className="hint">напр. до 140/90</span><input name="bpTarget" defaultValue={p.bpTarget} /></label>
      <label>Плата на місяць, грн <span className="hint">узгоджена сума; без неї онлайн-оплата недоступна</span><input name="monthlyFee" type="number" min={0} step={50} defaultValue={p.monthlyFee ?? ""} /></label>
      <label>Оплачено до <span className="hint">заповнюється автоматично після оплати; вручну — для готівки чи переказу</span><input name="paidUntil" type="date" defaultValue={p.paidUntil ? p.paidUntil.toLocaleDateString("en-CA", { timeZone: "Europe/Kyiv" }) : ""} /></label>
      <label className="w">Службова нотатка <span className="hint">родичам не видно</span><textarea name="internalNote" rows={2} defaultValue={p.internalNote} /></label>
      <div className="acts"><button className="btn blue">Зберегти</button></div>
    </form>
  );
}
