"use server";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { createSession, deleteSession, requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { LEAD_STATUSES } from "@/lib/format";

/* ---------- Вхід ---------- */

const attempts = new Map<string, { n: number; until: number }>();

export async function login(_prev: { error?: string; email?: string }, fd: FormData): Promise<{ error?: string; email?: string }> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const a = attempts.get(email);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "Забагато спроб. Спробуйте через 10 хвилин.", email };

  const db = await getDb();
  const [u] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!u || !u.active || !(await bcrypt.compare(password, u.passwordHash))) {
    const n = (a && a.until > Date.now() ? a.n : 0) + 1;
    attempts.set(email, { n, until: Date.now() + 10 * 60_000 });
    return { error: "Невірний email або пароль", email };
  }
  attempts.delete(email);
  await createSession({ userId: u.id, name: u.name, role: u.role });
  await audit(u.id, "login", "user", u.id);
  // Медсестра працює з телефона: одразу на мобільний екран візитів.
  redirect(u.role === "nurse" ? "/admin/m" : "/admin");
}

export async function logout() {
  await deleteSession();
  redirect("/admin/login");
}

/* ---------- Допоміжне ---------- */

const int = z.coerce.number().int().min(0);
const optInt = z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(0).nullable());
const bool = z.preprocess((v) => v === "on" || v === "true", z.boolean());

function fail(path: string, msg: string): never {
  redirect(`${path}?error=${encodeURIComponent(msg)}`);
}

function refreshSite() {
  revalidatePath("/", "layout");
}

/** «Назва | значення» по рядку → масив особливостей пакета. */
function parseFeatures(text: string) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [label, ...rest] = l.split("|");
    return { label: label.trim(), value: rest.join("|").trim() };
  });
}

/* ---------- Пакети ---------- */

const PackageSchema = z.object({
  name: z.string().trim().min(1, "Вкажіть назву"),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/, "Код: латиниця, цифри, дефіс"),
  tagline: z.string().trim().default(""),
  priceFrom: int,
  priceTo: optInt,
  nurseVisitsPerMonth: optInt,
  doctorVisitsPerMonth: optInt,
  features: z.string().default(""),
  highlighted: bool,
  active: bool,
  sort: int.default(0),
});

export async function savePackage(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = String(fd.get("id") ?? "new");
  const back = `/admin/packages/${id}`;
  const p = PackageSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) fail(back, p.error.issues[0].message);
  const v = { ...p.data, features: parseFeatures(p.data.features), updatedAt: new Date() };
  if (v.priceTo != null && v.priceTo < v.priceFrom) fail(back, "Ціна «до» менша за ціну «від»");
  const db = await getDb();
  try {
    if (id === "new") {
      const [r] = await db.insert(s.packages).values(v).returning({ id: s.packages.id });
      await audit(me.userId, "create", "package", r.id, v);
    } else {
      await db.update(s.packages).set(v).where(eq(s.packages.id, Number(id)));
      await audit(me.userId, "update", "package", id, v);
    }
  } catch (e) {
    if (String(e).includes("unique")) fail(back, "Пакет з таким кодом уже існує");
    throw e;
  }
  refreshSite();
  redirect("/admin/packages?saved=1");
}

export async function deletePackage(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(s.packages).where(eq(s.packages.id, id));
  await audit(me.userId, "delete", "package", id);
  refreshSite();
  redirect("/admin/packages");
}

/* ---------- Додаткові послуги ---------- */

const ServiceSchema = z.object({
  name: z.string().trim().min(1, "Вкажіть назву"),
  description: z.string().trim().default(""),
  priceFrom: int,
  priceTo: optInt,
  unit: z.string().trim().min(1).default("за послугу"),
  active: bool,
  sort: int.default(0),
});

export async function saveService(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = String(fd.get("id") ?? "new");
  const p = ServiceSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) fail(`/admin/services/${id}`, p.error.issues[0].message);
  const v = { ...p.data, updatedAt: new Date() };
  const db = await getDb();
  if (id === "new") {
    const [r] = await db.insert(s.services).values(v).returning({ id: s.services.id });
    await audit(me.userId, "create", "service", r.id, v);
  } else {
    await db.update(s.services).set(v).where(eq(s.services.id, Number(id)));
    await audit(me.userId, "update", "service", id, v);
  }
  refreshSite();
  redirect("/admin/services?saved=1");
}

export async function deleteService(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(s.services).where(eq(s.services.id, id));
  await audit(me.userId, "delete", "service", id);
  refreshSite();
  redirect("/admin/services");
}

/* ---------- FAQ ---------- */

const FaqSchema = z.object({
  question: z.string().trim().min(1, "Вкажіть запитання"),
  answer: z.string().trim().min(1, "Вкажіть відповідь"),
  active: bool,
  sort: int.default(0),
});

export async function saveFaq(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = String(fd.get("id") ?? "new");
  const p = FaqSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) fail(`/admin/faq/${id}`, p.error.issues[0].message);
  const db = await getDb();
  if (id === "new") {
    const [r] = await db.insert(s.faq).values(p.data).returning({ id: s.faq.id });
    await audit(me.userId, "create", "faq", r.id);
  } else {
    await db.update(s.faq).set(p.data).where(eq(s.faq.id, Number(id)));
    await audit(me.userId, "update", "faq", id);
  }
  refreshSite();
  redirect("/admin/faq?saved=1");
}

export async function deleteFaq(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(s.faq).where(eq(s.faq.id, id));
  await audit(me.userId, "delete", "faq", id);
  refreshSite();
  redirect("/admin/faq");
}

/* ---------- Налаштування ---------- */

export async function saveSettings(fd: FormData) {
  const me = await requireUser(["admin"]);
  const db = await getDb();
  const rows = [...fd.entries()]
    .filter(([k]) => k.startsWith("s_"))
    .map(([k, v]) => ({ key: k.slice(2), value: String(v).trim() }));
  for (const r of rows) {
    await db.insert(s.settings).values(r)
      .onConflictDoUpdate({ target: s.settings.key, set: { value: sql`excluded.value` } });
  }
  await audit(me.userId, "update", "settings", undefined, Object.fromEntries(rows.map((r) => [r.key, r.value])));
  refreshSite();
  redirect("/admin/settings?saved=1");
}

/* ---------- Заявки ---------- */

const LeadUpdate = z.object({
  status: z.enum(Object.keys(LEAD_STATUSES) as [keyof typeof LEAD_STATUSES]),
  adminNote: z.string().trim().max(5000).default(""),
});

export async function updateLead(fd: FormData) {
  const me = await requireUser(["admin", "doctor"]);
  const id = Number(fd.get("id"));
  const p = LeadUpdate.safeParse(Object.fromEntries(fd));
  if (!p.success) fail(`/admin/leads/${id}`, p.error.issues[0].message);
  const db = await getDb();
  await db.update(s.leads).set({ ...p.data, updatedAt: new Date() }).where(eq(s.leads.id, id));
  await audit(me.userId, "update", "lead", id, { status: p.data.status });
  redirect(`/admin/leads/${id}?saved=1`);
}

/* ---------- Користувачі ---------- */

const UserSchema = z.object({
  name: z.string().trim().min(2, "Вкажіть ім'я"),
  email: z.email("Невірний email").transform((e) => e.toLowerCase()),
  role: z.enum(["admin", "doctor", "nurse"]),
  password: z.string().min(10, "Пароль щонайменше 10 символів"),
});

export async function createUser(fd: FormData) {
  const me = await requireUser(["admin"]);
  const p = UserSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) fail("/admin/users", p.error.issues[0].message);
  const db = await getDb();
  try {
    const [r] = await db.insert(s.users).values({
      name: p.data.name, email: p.data.email, role: p.data.role,
      passwordHash: await bcrypt.hash(p.data.password, 10),
    }).returning({ id: s.users.id });
    await audit(me.userId, "create", "user", r.id, { email: p.data.email, role: p.data.role });
  } catch (e) {
    if (String(e).includes("unique")) fail("/admin/users", "Користувач з таким email уже існує");
    throw e;
  }
  redirect("/admin/users?saved=1");
}

export async function toggleUser(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = Number(fd.get("id"));
  if (id === me.userId) fail("/admin/users", "Не можна вимкнути власний обліковий запис");
  const db = await getDb();
  await db.update(s.users).set({ active: sql`not ${s.users.active}` }).where(eq(s.users.id, id));
  await audit(me.userId, "toggle", "user", id);
  redirect("/admin/users");
}

export async function resetPassword(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = Number(fd.get("id"));
  const password = String(fd.get("password") ?? "");
  if (password.length < 10) fail("/admin/users", "Пароль щонайменше 10 символів");
  const db = await getDb();
  await db.update(s.users).set({ passwordHash: await bcrypt.hash(password, 10) }).where(eq(s.users.id, id));
  await audit(me.userId, "reset_password", "user", id);
  redirect("/admin/users?saved=1");
}

/* ---------- Сторінки сайту ---------- */

const RESERVED = new Set(["admin", "api", "_next", "favicon.ico", "robots.txt", "sitemap.xml"]);

const PageSchema = z.object({
  title: z.string().trim().min(1, "Вкажіть заголовок"),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/, "Адреса: латиниця, цифри, дефіс")
    .refine((v) => !RESERVED.has(v), "Ця адреса зарезервована"),
  menuTitle: z.string().trim().max(40).default(""),
  summary: z.string().trim().max(300).default(""),
  body: z.string().max(50000).default(""),
  published: bool,
  showInMenu: bool,
  showInFooter: bool,
  sort: int.default(0),
});

export type PageFormState = { error?: string; values?: Record<string, string> };

/** Повертає помилку разом із введеним текстом, щоб довгий текст сторінки не губився. */
export async function savePage(_prev: PageFormState, fd: FormData): Promise<PageFormState> {
  const me = await requireUser(["admin"]);
  const id = String(fd.get("id") ?? "new");
  const values = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  const p = PageSchema.safeParse(values);
  if (!p.success) return { error: p.error.issues[0].message, values };
  const v = { ...p.data, updatedAt: new Date() };
  const db = await getDb();
  let newId = id;
  try {
    if (id === "new") {
      const [r] = await db.insert(s.pages).values(v).returning({ id: s.pages.id });
      newId = String(r.id);
      await audit(me.userId, "create", "page", r.id, { slug: v.slug });
    } else {
      await db.update(s.pages).set(v).where(eq(s.pages.id, Number(id)));
      await audit(me.userId, "update", "page", id, { slug: v.slug });
    }
  } catch (e) {
    if (String(e).includes("unique")) return { error: "Сторінка з такою адресою вже існує", values };
    throw e;
  }
  refreshSite();
  redirect(`/admin/pages/${newId}?saved=1`);
}

export async function deletePage(fd: FormData) {
  const me = await requireUser(["admin"]);
  const id = Number(fd.get("id"));
  const db = await getDb();
  await db.delete(s.pages).where(eq(s.pages.id, id));
  await audit(me.userId, "delete", "page", id);
  refreshSite();
  redirect("/admin/pages");
}
