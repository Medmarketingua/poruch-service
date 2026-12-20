import Link from "next/link";

const TABS = [
  { k: "pool", href: "/admin/plan", label: "Пул завдань" },
  { k: "day", href: "/admin/plan/day", label: "Маршрут і карта" },
  { k: "monitor", href: "/admin/plan/monitor", label: "Монітор дня" },
  { k: "calendar", href: "/admin/plan/calendar", label: "Календар служби" },
];

export default function PlanTabs({ cur }: { cur: string }) {
  return (
    <nav className="filters tabs">
      {TABS.map((t) => <Link key={t.k} href={t.href} aria-current={t.k === cur}>{t.label}</Link>)}
    </nav>
  );
}
