import type { Visit } from "@/db/schema";
import { dateToKyivInput, VISIT_STATUSES } from "@/lib/format";
import { saveVisit } from "@/app/admin/care-actions";

export default function VisitForm({ id, patientId, v }: { id: string; patientId: number; v: Partial<Visit> }) {
  const now = new Date();
  return (
    <form className="card form" action={saveVisit}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="patientId" value={patientId} />
      <label>Початок візиту<input name="startedAt" type="datetime-local" required defaultValue={dateToKyivInput(v.startedAt ?? now)} /></label>
      <label>Кінець візиту<input name="endedAt" type="datetime-local" defaultValue={dateToKyivInput(v.endedAt)} /></label>
      <label className="w">Загальний стан
        <select name="status" defaultValue={v.status ?? "ok"}>{Object.entries(VISIT_STATUSES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        <span className="hint">«Тривога» — повідомте лікаря одразу, не чекаючи звіту.</span></label>
      <fieldset className="w vit-in"><legend>Показники</legend>
        <label>Тиск, верхній<input name="bpSys" type="number" min={50} max={300} defaultValue={v.bpSys ?? ""} /></label>
        <label>Тиск, нижній<input name="bpDia" type="number" min={30} max={200} defaultValue={v.bpDia ?? ""} /></label>
        <label>Пульс<input name="pulse" type="number" min={20} max={250} defaultValue={v.pulse ?? ""} /></label>
        <label>SpO₂, %<input name="spo2" type="number" min={50} max={100} defaultValue={v.spo2 ?? ""} /></label>
        <label>Цукор, ммоль/л<input name="glucose" inputMode="decimal" defaultValue={v.glucose ?? ""} /></label>
        <label>Температура<input name="temperature" inputMode="decimal" defaultValue={v.temperature ?? ""} /></label>
        <label>Вага, кг<input name="weight" inputMode="decimal" defaultValue={v.weight ?? ""} /></label>
      </fieldset>
      <label className="w">Що зроблено <span className="hint">кожен пункт з нового рядка</span><textarea name="done" rows={4} defaultValue={v.done} placeholder={"Виміряно показники\nТаблетницю розкладено на 7 днів"} /></label>
      <label className="w">Самопочуття й побут<textarea name="wellbeing" rows={3} defaultValue={v.wellbeing} /></label>
      <label className="w">Ліки <span className="hint">запас, пропуски, рецепти</span><textarea name="medsNote" rows={2} defaultValue={v.medsNote} /></label>
      <label className="w">Що потрібно від родини <span className="hint">порожньо — «нічого»</span><textarea name="familyAction" rows={2} defaultValue={v.familyAction} /></label>
      <label>Наступний візит<input name="nextVisitAt" type="datetime-local" defaultValue={dateToKyivInput(v.nextVisitAt)} /></label>
      <label className="chk" style={{ alignSelf: "end" }}><input type="checkbox" name="published" defaultChecked={v.published ?? true} /> Показати звіт родичам</label>
      <div className="acts"><button className="btn blue">Зберегти звіт</button></div>
    </form>
  );
}
