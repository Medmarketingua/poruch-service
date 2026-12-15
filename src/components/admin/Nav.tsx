"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; badge?: number };

export default function Nav({ items }: { items: Item[] }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        const cur = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={cur ? "page" : undefined}>
            {i.label}{i.badge ? <span className="badge">{i.badge}</span> : null}
          </Link>
        );
      })}
    </>
  );
}
