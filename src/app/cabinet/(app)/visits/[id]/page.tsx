import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { accessLevel, requireRelative } from "@/lib/family-auth";
import { audit } from "@/lib/audit";
import { dayLong, time, dateTime, VISIT_STATUSES } from "@/lib/format";

const lines = (t: string) => t.split("\n").map((l) => l.replace(/^[-•]\s*/, "").trim()).filter(Boolean);

export default async function VisitReport({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRelative();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const db = await getDb();
  const [row] = await db.select({ v: s.visits, patient: s.patients.fullName, staff: s.users.name }).from(s.visits)
    .innerJoin(s.patients, eq(s.patients.id, s.visits.patientId)).leftJoin(s.users, eq(s.users.id, s.visits.staffId))
    .where(and(eq(s.visits.id, id), eq(s.visits.published, true)));
  const level = row ? await accessLevel(me.relativeId, row.v.patientId) : null;
  if (!row || !level) notFound();
  const v = row.v;
  const health = level !== "visit", full = level === "full";
  // ЗД-09: кожен перегляд звіту родичем — у журнал.
  await audit(null, "view", "visit", v.id, { relativeId: me.relativeId, level });
  const vit = [
    v.bpSys && v.bpDia ? ["Тиск", `${v.bpSys}/${v.bpDia}`] : null,
    v.pulse ? ["Пульс", String(v.pulse)] : null,
    v.glucose != null ? ["Цукор", String(v.glucose).replace(".", ",")] : null,
    v.spo2 ? ["SpO₂", `${v.spo2}%`] : null,
    v.temperature != null ? ["Температура", String(v.temperature).replace(".", ",")] : null,
    v.weight != null ? ["Вага", `${String(v.weight).replace(".", ",")} кг`] : null,
  ].filter(Boolean) as [string, string][];
  return (
    <>
      <p style={{ margin: 0 }}><Link href={`/cabinet/p/${v.patientId}`}>← {row.patient}</Link></p>
      <h1>Візит {dayLong(v.startedAt)}</h1>
      <p className="sub">{time(v.startedAt)}{v.endedAt ? `–${time(v.endedAt)}` : ""}{row.staff ? ` · ${row.staff}` : ""}</p>
      {!health && <div className="box consent-note">Пацієнт дав згоду лише на інформацію про факт візиту. Подробиці звіту доступні за окремою згодою пацієнта.</div>}
      {health && <div className={`banner ${v.status}`}><b>{VISIT_STATUSES[v.status]}</b>
        <span><b style={{ fontSize: 16 }}>Що потрібно від вас:</b> {v.familyAction || "нічого."}</span></div>}
      {health && vit.length > 0 && <div className="box"><h2>Показники</h2><div className="vitals">{vit.map(([k, val]) => <div key={k}>{k}<strong>{val}</strong></div>)}</div></div>}
      {health && v.done && <div className="box"><h2>Що зроблено</h2><ul>{lines(v.done).map((l, i) => <li key={i}>{l}</li>)}</ul></div>}
      {health && v.wellbeing && <div className="box"><h2>Самопочуття й побут</h2><p className="pre">{v.wellbeing}</p></div>}
      {full && v.medsNote && <div className="box"><h2>Ліки</h2><p className="pre">{v.medsNote}</p></div>}
      {full && v.doctorReviewedAt && <div className="box"><h2>Лікар переглянув звіт</h2><p className="pre">{v.doctorComment || "Без зауважень."}</p><p className="note" style={{ margin: "6px 0 0" }}>{dateTime(v.doctorReviewedAt)}</p></div>}
      {v.nextVisitAt && <div className="box"><h2>Наступний візит</h2><p style={{ margin: 0 }}>{dayLong(v.nextVisitAt)}, {time(v.nextVisitAt)}</p></div>}
    </>
  );
}
