import "../admin.css";
import { eq, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { ROLES } from "@/lib/format";
import { staffUnread } from "@/lib/chat";
import Nav from "@/components/admin/Nav";
import { logout } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Адмін-панель — Поруч", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser(["admin", "doctor", "nurse"]);
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.leads).where(eq(s.leads.status, "new"));
  const unread = (await staffUnread(me)).reduce((a, u) => a + u.n, 0);
  const isAdmin = me.role === "admin";
  const items = [
    { href: "/admin", label: "Огляд" },
    ...(me.role !== "nurse" ? [{ href: "/admin/leads", label: "Заявки", badge: n }] : []),
    { href: "/admin/patients", label: me.role === "nurse" ? "Мої пацієнти" : "Пацієнти" },
    ...(me.role !== "nurse" ? [{ href: "/admin/plan", label: "Планування" }] : []),
    { href: "/admin/messages", label: "Повідомлення", badge: unread },
    { href: "/admin/telegram", label: "Telegram" },
    { href: "/admin/m", label: "📱 Мобільна форма" },
    ...(isAdmin ? [
      { href: "/admin/payments", label: "Оплати" },
      { href: "/admin/packages", label: "Пакети" },
      { href: "/admin/services", label: "Дод. послуги" },
      { href: "/admin/pages", label: "Сторінки" },
      { href: "/admin/faq", label: "FAQ" },
      { href: "/admin/settings", label: "Налаштування сайту" },
      { href: "/admin/users", label: "Користувачі" },
    ] : []),
  ];
  return (
    <div className="adm">
      <aside>
        <div className="brand">Поруч · адмін</div>
        <Nav items={items} />
        <a href="/" target="_blank">Відкрити сайт ↗</a>
        <div className="me">{me.name} · {ROLES[me.role]}
          <form action={logout}><button>Вийти</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
