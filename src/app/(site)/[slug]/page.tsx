import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPage, getSettings } from "@/lib/data";
import Markdown from "@/components/Markdown";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPage((await params).slug);
  if (!p) return {};
  const st = await getSettings();
  return { title: `${p.title} — ${st.brand}`, description: p.summary || undefined };
}

export default async function SitePage({ params }: Props) {
  const { slug } = await params;
  const p = await getPage(slug);
  if (!p) notFound();
  const st = slug === "contacts" ? await getSettings() : null;
  return (
    <section className="band"><div className="in page">
      <h1>{p.title}</h1>
      {p.summary && <p className="lead">{p.summary}</p>}
      {st && (
        <div className="contact-card">
          <div><span>Телефон</span><a href={`tel:${st.phone.replace(/[^+\d]/g, "")}`}>{st.phone}</a></div>
          <div><span>Telegram / Viber</span><b>{st.messenger}</b></div>
          <div><span>Email</span><a href={`mailto:${st.email}`}>{st.email}</a></div>
          <div><span>Адреса</span><b>{st.address}</b></div>
          <div><span>Візити</span><b>{st.hours_visits}, будні</b></div>
          <div><span>Зв&apos;язок</span><b>{st.hours_contact}</b></div>
        </div>
      )}
      <Markdown>{p.body}</Markdown>
      {slug !== "privacy" && <p style={{ marginTop: 32 }}><Link className="btn blue" href="/#order">Залишити заявку</Link></p>}
    </div></section>
  );
}
