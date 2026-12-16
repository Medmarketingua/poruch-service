import "../admin.css";
import "./m.css";
import Link from "next/link";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Візити — Поруч", robots: { index: false } };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#1f5fd1" };

export default async function MobileLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  return (
    <div className="mob">
      <header><Link href="/admin/m">Поруч · візити</Link><span>{me.name.split(" ")[0]}</span></header>
      <main>{children}</main>
      <footer><Link href="/admin">Повна адмінка</Link></footer>
    </div>
  );
}
