import "../site.css";
import Link from "next/link";
import { getPublishedPages, getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="10" fill="#1f5fd1" />
      <path d="M8 18 17 10l9 8v8H8z" fill="#fff" />
      <path d="M15 15h4v3h3v4h-3v3h-4v-3h-3v-4h3z" fill="#e5484d" />
    </svg>
  );
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [st, pages] = await Promise.all([getSettings(), getPublishedPages()]);
  const menu = pages.filter((p) => p.showInMenu);
  const footer = pages.filter((p) => p.showInFooter);
  return (
    <>
      <header className="site"><div className="in">
        <Link className="logo" href="/"><Logo /><span>{st.brand} <small>{st.brand_note}</small></span></Link>
        <nav className="links">
          <Link href="/#how">Як це працює</Link>
          <Link href="/#prices">Пакети</Link>
          <Link href="/#services">Послуги</Link>
          <Link href="/#team">Лікар і центр</Link>
          <Link href="/#faq">FAQ</Link>
          {menu.map((p) => <Link key={p.slug} href={`/${p.slug}`}>{p.menuTitle || p.title}</Link>)}
        </nav>
        <Link className="cab-link" href="/cabinet">Кабінет родини</Link>
        <Link className="btn" href="/#order">Залишити заявку</Link>
      </div></header>
      <main>{children}</main>
      <footer className="band site"><div className="in">
        <div><b>{st.brand} — медичний патронаж</b><br />Патронажна служба КНП «ЦПМСД №2 Дарницького району м. Києва»
          {footer.length > 0 && <ul>{footer.map((p) => <li key={p.slug}><Link href={`/${p.slug}`}>{p.title}</Link></li>)}</ul>}</div>
        <div><b>Контакти</b><br />{st.phone}<br />Telegram / Viber: {st.messenger}<br />{st.email}</div>
        <div><b>Адреса</b><br />{st.address}<br />{st.license}</div>
      </div></footer>
    </>
  );
}
