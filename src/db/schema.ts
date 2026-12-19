import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, pgEnum, index, real, primaryKey, uniqueIndex,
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
  /** Telegram-чат для робочих сповіщень (повідомлення родин). */
  tgChatId: text("tg_chat_id"),
  tgCode: text("tg_code").unique(),
  tgCodeAt: timestamp("tg_code_at", { withTimezone: true }),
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

/* ---------- Кабінет родича ---------- */

export const patientStatusEnum = pgEnum("patient_status", ["onboarding", "active", "paused", "ended"]);
export const visitStatusEnum = pgEnum("visit_status", ["ok", "attention", "alert"]);

/** Пацієнт служби. */
export const patients = pgTable("patients", {
  id: serial("id").primaryKey(),
  fullName: text("full_name").notNull(),
  birthYear: integer("birth_year"),
  address: text("address").notNull().default(""),
  area: text("area").notNull().default(""),
  phone: text("phone").notNull().default(""),
  packageId: integer("package_id").references(() => packages.id, { onDelete: "set null" }),
  nurseId: integer("nurse_id").references(() => users.id, { onDelete: "set null" }),
  doctorId: integer("doctor_id").references(() => users.id, { onDelete: "set null" }),
  leadId: integer("lead_id").references(() => leads.id, { onDelete: "set null" }),
  status: patientStatusEnum("status").notNull().default("onboarding"),
  diagnoses: text("diagnoses").notNull().default(""),
  medications: text("medications").notNull().default(""),
  carePlan: text("care_plan").notNull().default(""),
  bpTarget: text("bp_target").notNull().default(""),
  /** Узгоджена щомісячна плата, грн (пакет має діапазон, точну суму фіксує адміністратор). */
  monthlyFee: integer("monthly_fee"),
  /** Координати для карти й маршруту (ФТ-17). */
  lat: real("lat"),
  lng: real("lng"),
  /** Зручне родині вікно візиту, напр. 10:00–13:00 (ФТ-16). */
  windowFrom: text("window_from").notNull().default(""),
  windowTo: text("window_to").notNull().default(""),
  visitMinutes: integer("visit_minutes").notNull().default(45),
  /** До якої дати оплачено обслуговування. */
  paidUntil: timestamp("paid_until", { withTimezone: true }),
  internalNote: text("internal_note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Обліковий запис родича (окремо від працівників). */
export const relatives = pgTable("relatives", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  country: text("country").notNull().default(""),
  passwordHash: text("password_hash").notNull(),
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  /** Telegram-чат для сповіщень про звіти й відповіді служби. */
  tgChatId: text("tg_chat_id"),
  tgCode: text("tg_code").unique(),
  tgCodeAt: timestamp("tg_code_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const patientRelatives = pgTable("patient_relatives", {
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  relativeId: integer("relative_id").notNull().references(() => relatives.id, { onDelete: "cascade" }),
  relation: text("relation").notNull().default(""),
  /**
   * Рівень доступу за згодою пацієнта (ФТ-36): visit — лише факт і дата візиту;
   * summary — самопочуття й показники; full — повний звіт із діагнозами й призначеннями.
   * Без згоди — visit.
   */
  accessLevel: text("access_level", { enum: ["visit", "summary", "full"] }).notNull().default("visit"),
}, (t) => [primaryKey({ columns: [t.patientId, t.relativeId] })]);

/** Візит медсестри / лікаря зі звітом для родини. */
export const visits = pgTable("visits", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  staffId: integer("staff_id").references(() => users.id, { onDelete: "set null" }),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  status: visitStatusEnum("status").notNull().default("ok"),
  bpSys: integer("bp_sys"),
  bpDia: integer("bp_dia"),
  pulse: integer("pulse"),
  glucose: real("glucose"),
  spo2: integer("spo2"),
  temperature: real("temperature"),
  weight: real("weight"),
  done: text("done").notNull().default(""),
  wellbeing: text("wellbeing").notNull().default(""),
  medsNote: text("meds_note").notNull().default(""),
  familyAction: text("family_action").notNull().default(""),
  nextVisitAt: timestamp("next_visit_at", { withTimezone: true }),
  doctorComment: text("doctor_comment").notNull().default(""),
  doctorReviewedAt: timestamp("doctor_reviewed_at", { withTimezone: true }),
  published: boolean("published").notNull().default(true),
  /** Коли родичам надіслано сповіщення про звіт (щоб не дублювати). */
  notifiedAt: timestamp("notified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("visits_patient_idx").on(t.patientId, t.startedAt)]);

export type Patient = typeof patients.$inferSelect;
export type Relative = typeof relatives.$inferSelect;
export type Visit = typeof visits.$inferSelect;

/** Чат родини зі службою щодо конкретного пацієнта. */
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  relativeId: integer("relative_id").references(() => relatives.id, { onDelete: "set null" }),
  staffId: integer("staff_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  readByStaffAt: timestamp("read_by_staff_at", { withTimezone: true }),
  readByFamilyAt: timestamp("read_by_family_at", { withTimezone: true }),
}, (t) => [index("messages_patient_idx").on(t.patientId, t.createdAt)]);

export type Message = typeof messages.$inferSelect;

/** Замовлення в LiqPay: щомісячна підписка або разова оплата місяця. */
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderId: text("order_id").notNull().unique(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  relativeId: integer("relative_id").references(() => relatives.id, { onDelete: "set null" }),
  kind: text("kind", { enum: ["subscription", "month"] }).notNull(),
  amount: integer("amount").notNull(),
  currency: text("currency").notNull().default("UAH"),
  description: text("description").notNull(),
  /** created → success / subscribed → unsubscribed, або failure / error / reversed */
  status: text("status").notNull().default("created"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("orders_patient_idx").on(t.patientId)]);

/** Кожен фактичний платіж (включно з регулярними списаннями підписки). */
export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  liqpayPaymentId: text("liqpay_payment_id").notNull().unique(),
  orderId: text("order_id").notNull(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  amount: real("amount").notNull(),
  currency: text("currency").notNull(),
  status: text("status").notNull(),
  action: text("action").notNull().default(""),
  sandbox: boolean("sandbox").notNull().default(false),
  raw: jsonb("raw"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("payments_patient_idx").on(t.patientId, t.createdAt)]);

export type Order = typeof orders.$inferSelect;
export type Payment = typeof payments.$inferSelect;

/** Згоди пацієнта (ФТ-08, ФТ-36). Відкликана згода лишається в історії з датою відкликання. */
export const consents = pgTable("consents", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  /** pd — обробка персональних даних; intervention — інформована згода на втручання; proxy — довірена особа; family — доступ родича */
  kind: text("kind", { enum: ["pd", "intervention", "proxy", "family"] }).notNull(),
  relativeId: integer("relative_id").references(() => relatives.id, { onDelete: "set null" }),
  level: text("level", { enum: ["visit", "summary", "full"] }),
  /** Хто дав згоду: пацієнт або законний представник (для недієздатного пацієнта). */
  givenBy: text("given_by", { enum: ["patient", "legal_rep"] }).notNull().default("patient"),
  repName: text("rep_name").notNull().default(""),
  /** signature — підпис на екрані; paper — паперовий бланк (скан у справі). */
  method: text("method", { enum: ["signature", "paper"] }).notNull(),
  signature: text("signature"),
  note: text("note").notNull().default(""),
  givenAt: timestamp("given_at", { withTimezone: true }).notNull().defaultNow(),
  recordedBy: integer("recorded_by").references(() => users.id, { onDelete: "set null" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedBy: integer("revoked_by").references(() => users.id, { onDelete: "set null" }),
}, (t) => [index("consents_patient_idx").on(t.patientId)]);

export type Consent = typeof consents.$inferSelect;
export type AccessLevel = "visit" | "summary" | "full";

/** Календар служби (ФТ-15): зміна, відпустка, лікарняний або вихідний на конкретний день. */
export const shifts = pgTable("shifts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  day: text("day").notNull(), // YYYY-MM-DD, київський день
  kind: text("kind", { enum: ["shift", "vacation", "sick", "off"] }).notNull().default("shift"),
  from: text("from").notNull().default("09:00"),
  to: text("to").notNull().default("17:00"),
  car: boolean("car").notNull().default(false),
  note: text("note").notNull().default(""),
}, (t) => [uniqueIndex("shifts_user_day").on(t.userId, t.day)]);

/** Завдання на візит (ФТ-12, 16, 19, 21). pool — нерозподілене; planned — у маршруті на день. */
export const visitTasks = pgTable("visit_tasks", {
  id: serial("id").primaryKey(),
  patientId: integer("patient_id").notNull().references(() => patients.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["nurse", "doctor"] }).notNull().default("nurse"),
  dueBy: text("due_by").notNull(), // YYYY-MM-DD: виконати до цієї дати
  priority: text("priority", { enum: ["normal", "high", "urgent"] }).notNull().default("normal"),
  minutes: integer("minutes").notNull().default(45),
  windowFrom: text("window_from").notNull().default(""),
  windowTo: text("window_to").notNull().default(""),
  note: text("note").notNull().default(""),
  source: text("source", { enum: ["plan", "manual"] }).notNull().default("manual"),
  status: text("status", { enum: ["pool", "planned", "en_route", "on_site", "done", "missed", "cancelled"] }).notNull().default("pool"),
  staffId: integer("staff_id").references(() => users.id, { onDelete: "set null" }),
  day: text("day"), // YYYY-MM-DD, день у маршруті
  seq: integer("seq").notNull().default(0),
  plannedTime: text("planned_time"), // HH:MM, розрахунковий час прибуття
  publishedAt: timestamp("published_at", { withTimezone: true }),
  enRouteAt: timestamp("en_route_at", { withTimezone: true }),
  arrivedAt: timestamp("arrived_at", { withTimezone: true }),
  doneAt: timestamp("done_at", { withTimezone: true }),
  reason: text("reason").notNull().default(""),
  visitId: integer("visit_id").references(() => visits.id, { onDelete: "set null" }),
  createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("visit_tasks_day_idx").on(t.day, t.staffId), index("visit_tasks_patient_idx").on(t.patientId, t.status)]);

export type Shift = typeof shifts.$inferSelect;
export type VisitTask = typeof visitTasks.$inferSelect;
