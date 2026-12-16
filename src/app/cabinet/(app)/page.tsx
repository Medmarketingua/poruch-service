import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRelative, familyPatients } from "@/lib/family-auth";

export default async function CabinetHome() {
  const me = await requireRelative();
  const pts = await familyPatients(me.relativeId);
  if (pts.length === 1) redirect(`/cabinet/p/${pts[0].p.id}`);
  return (
    <>
      <h1>Вітаємо, {me.name}</h1>
      {pts.length === 0 ? (
        <div className="box">Доступ до пацієнта ще не налаштовано. Служба додасть його після укладення договору.</div>
      ) : (
        <div className="box"><ul className="vlist">
          {pts.map(({ p, relation }) => <li key={p.id}><Link href={`/cabinet/p/${p.id}`}><b>{p.fullName}</b><span className="meta">{relation}</span></Link></li>)}
        </ul></div>
      )}
    </>
  );
}
