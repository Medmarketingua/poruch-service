import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

export type Settings = Record<string, string>;

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.select().from(s.settings);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function getActivePackages() {
  const db = await getDb();
  return db.select().from(s.packages).where(eq(s.packages.active, true)).orderBy(asc(s.packages.sort), asc(s.packages.id));
}

export async function getActiveServices() {
  const db = await getDb();
  return db.select().from(s.services).where(eq(s.services.active, true)).orderBy(asc(s.services.sort), asc(s.services.id));
}

export async function getActiveFaq() {
  const db = await getDb();
  return db.select().from(s.faq).where(eq(s.faq.active, true)).orderBy(asc(s.faq.sort), asc(s.faq.id));
}

export async function getPublishedPages() {
  const db = await getDb();
  return db.select({ slug: s.pages.slug, title: s.pages.title, menuTitle: s.pages.menuTitle, showInMenu: s.pages.showInMenu, showInFooter: s.pages.showInFooter })
    .from(s.pages).where(eq(s.pages.published, true)).orderBy(asc(s.pages.sort), asc(s.pages.id));
}

export async function getPage(slug: string) {
  const db = await getDb();
  const [p] = await db.select().from(s.pages).where(and(eq(s.pages.slug, slug), eq(s.pages.published, true)));
  return p;
}
