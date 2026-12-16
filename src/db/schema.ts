import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, pgEnum, index,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "doctor", "nurse"]);
export const leadStatusEnum = pgEnum("lead_status", [
  "new", "contacted", "consultation", "contract", "active", "rejected",
]);

export type Feature = { label: string; value: string };

/** Пакети підписки. Ціни й склад редагуються з адмінки. */
export const packages = pgTable("packages", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  tagline: text("tagline").notNull().default(""),
  priceFrom: integer("price_from").notNull(),
  priceTo: integer("price_to"),
  nurseVisitsPerMonth: integer("nurse_visits_per_month"),
  doctorVisitsPerMonth: integer("doctor_visits_per_month"),
  features: jsonb("features").$type<Feature[]>().notNull().default([]),
  highlighted: boolean("highlighted").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Додаткові послуги понад підписку (аналізи, ЕКГ, крапельниці...). */
export const services = pgTable("services", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  priceFrom: integer("price_from").notNull(),
  priceTo: integer("price_to"),
  unit: text("unit").notNull().default("за послугу"),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const faq = pgTable("faq", {
  id: serial("id").primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  active: boolean("active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/** Заявки з сайту. */
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  name: text("name").notNull(),
  country: text("country").notNull().default(""),
  contact: text("contact").notNull(),
  relation: text("relation").notNull().default(""),
  area: text("area").notNull().default(""),
  packageId: integer("package_id").references(() => packages.id, { onDelete: "set null" }),
  note: text("note").notNull().default(""),
  consent: boolean("consent").notNull(),
  status: leadStatusEnum("status").notNull().default("new"),
  adminNote: text("admin_note").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("leads_status_idx").on(t.status), index("leads_created_idx").on(t.createdAt)]);

/** Налаштування сайту: контакти, тексти, ПІБ лікаря тощо. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("admin"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Журнал дій в адмінці (хто що змінив). */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  data: jsonb("data"),
});

export type Package = typeof packages.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type FaqItem = typeof faq.$inferSelect;
export type User = typeof users.$inferSelect;

/** Окремі сторінки сайту (Про службу, Контакти, Умови...). Текст у Markdown, редагується в адмінці. */
export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  menuTitle: text("menu_title").notNull().default(""),
  summary: text("summary").notNull().default(""),
  body: text("body").notNull().default(""),
  published: boolean("published").notNull().default(true),
  showInMenu: boolean("show_in_menu").notNull().default(false),
  showInFooter: boolean("show_in_footer").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Page = typeof pages.$inferSelect;
