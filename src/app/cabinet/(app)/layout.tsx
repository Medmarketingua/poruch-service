import "../cabinet.css";
import Link from "next/link";
import { requireRelative, familyPatients } from "@/lib/family-auth";
import { familyLogout } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Кабінет родини — Поруч", robots: { index: false } };

export default async function CabinetLayout({ children }: { children: React.ReactNode }) {
  const me = await requireRelative();
  const pts = await familyPatients(me.relativeId);
  return (
    <div className="cab">
      <header>
        <Link className="brand" href="/cabinet">Поруч · кабінет родини</Link>
        <nav>
          {pts.length > 1 && pts.map(({ p }) => <Link key={p.id} href={`/cabinet/p/${p.id}`}>{p.fullName.split(" ").slice(0, 2).join(" ")}</Link>)}
          <Link href="/cabinet/notifications">Сповіщення</Link>
          <span style={{ color: "#dbe6ff", fontSize: 14 }}>{me.name}</span>
          <form action={familyLogout}><button>Вийти</button></form>
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
}
