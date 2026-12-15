import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as s from "./schema";

type AnyDb = PostgresJsDatabase<typeof s>;

/** Стартові дані. Виконується лише на порожній базі, нічого не перезаписує. */
export async function seed(db: AnyDb) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.packages);
  if (n === 0) {
    await db.insert(s.packages).values([
      {
        slug: "basic", name: "Базовий", sort: 1,
        tagline: "Щоб хтось регулярно бачив маму чи тата",
        priceFrom: 2000, priceTo: 3000, nurseVisitsPerMonth: 2, doctorVisitsPerMonth: 0,
        features: [
          { label: "Візити медсестри", value: "2 на місяць" },
          { label: "Лікар", value: "огляд + раз на квартал" },
          { label: "Зв'язок", value: "дзвінок щотижня" },
          { label: "Звіти", value: "після кожного візиту" },
        ],
      },
      {
        slug: "standard", name: "Стандарт", sort: 2, highlighted: true,
        tagline: "Для гіпертонії, діабету, серцевої недостатності",
        priceFrom: 4000, priceTo: 6000, nurseVisitsPerMonth: 4, doctorVisitsPerMonth: 1,
        features: [
          { label: "Візити медсестри", value: "щотижня" },
          { label: "Лікар", value: "раз на місяць" },
          { label: "Зв'язок", value: "відеодзвінок з лікарем" },
          { label: "Звіти", value: "після візиту + підсумок місяця" },
        ],
      },
      {
        slug: "intensive", name: "Інтенсивний", sort: 3,
        tagline: "Після інсульту, при маломобільності, у важкий період",
        priceFrom: 8000, priceTo: 10000, nurseVisitsPerMonth: 10, doctorVisitsPerMonth: 2,
        features: [
          { label: "Візити медсестри", value: "2–3 на тиждень" },
          { label: "Лікар", value: "двічі на місяць" },
          { label: "Зв'язок", value: "відеодзвінки за потреби" },
          { label: "Звіти", value: "після візиту + підсумок місяця" },
        ],
      },
    ]);
  }

  const [{ m }] = await db.select({ m: sql<number>`count(*)::int` }).from(s.services);
  if (m === 0) {
    await db.insert(s.services).values([
      { name: "Забір крові вдома", description: "Вартість аналізів у лабораторії оплачується окремо", priceFrom: 300, priceTo: 400, sort: 1 },
      { name: "ЕКГ вдома", description: "Запис і розшифровка лікарем служби", priceFrom: 500, priceTo: 700, sort: 2 },
      { name: "Перев'язка", description: "За призначенням лікаря, матеріали включено", priceFrom: 300, priceTo: 500, sort: 3 },
      { name: "Ін'єкція", description: "Внутрішньом'язова або підшкірна, за призначенням", priceFrom: 200, priceTo: 300, sort: 4 },
      { name: "Крапельниця", description: "За призначенням лікаря, без вартості препарату", priceFrom: 700, priceTo: 1000, sort: 5 },
      { name: "Позаплановий візит медсестри", description: "Понад ліміт пакета", priceFrom: 600, priceTo: 800, unit: "за візит", sort: 6 },
    ]);
  }

  const [{ f }] = await db.select({ f: sql<number>`count(*)::int` }).from(s.faq);
  if (f === 0) {
    await db.insert(s.faq).values([
      { sort: 1, question: "Як оплатити з-за кордону?", answer: "Карткою будь-якого банку, зокрема іноземною, щомісяця. Платить фізична особа: ви або сам пацієнт. Рахунки й чеки зберігаються в кабінеті родича." },
      { sort: 2, question: "Чи справді приходитиме та сама медсестра?", answer: "Так, за кожним пацієнтом закріплена одна медсестра. На час її відпустки чи хвороби її підміняє колега, і ми попереджаємо вас заздалегідь." },
      { sort: 3, question: "Що буде, якщо мамі стане погано між візитами?", answer: "Медсестра й лікар служби на зв'язку в робочі години та вирішують, чи потрібен позаплановий візит. При загрозі життю — 103, ми одразу повідомляємо вас." },
      { sort: 4, question: "Чи потрібна декларація з сімейним лікарем вашого центру?", answer: "Найзручніше, коли декларація підписана з лікарем КНП «ЦПМСД №2»: тоді рецепти й направлення оформлюються без зайвих кроків. Якщо декларація з іншим лікарем, пояснимо, як бути." },
      { sort: 5, question: "Що входить у ціну, а що ні?", answer: "Входять візити, робота лікаря, витратні матеріали, звіти й кабінет родича. Ліки, аналізи та додаткові послуги оплачуються окремо." },
      { sort: 6, question: "Чи можна змінити пакет або зупинити підписку?", answer: "Так, пакет змінюється з наступного місяця, підписку можна зупинити. Точні умови будуть у договорі." },
      { sort: 7, question: "Ви працюєте в інших районах Києва?", answer: "Поки що лише в Дарницькому районі. Якщо ваші батьки живуть деінде, залиште заявку — ми повідомимо, коли розширимось." },
    ]);
  }

  const defaults: Record<string, string> = {
    brand: "Поруч",
    brand_note: "медичний патронаж · робоча назва",
    hero_title: "Ви далеко, а до мами приходить своя медсестра",
    hero_lead: "Регулярні візити однієї й тієї самої медсестри, контроль тиску, цукру й ліків, лікар, який знає вашого батька чи маму. Після кожного візиту ви отримуєте звіт, де б ви не були.",
    phone: "+380 (44) 000-00-00",
    messenger: "@poruch_placeholder",
    email: "email@placeholder.ua",
    address: "м. Київ, Дарницький район, адреса центру уточнюється",
    license: "Ліцензія МОЗ: реквізити буде додано",
    doctor_name: "Лікар служби — ПІБ буде додано",
    doctor_about: "Первинний огляд, план догляду, контроль роботи медсестри, відеоконсультації з родичами.",
    hours_visits: "8:00–18:00",
    hours_contact: "8:00–20:00",
    areas: "Позняки, Осокорки, Харківський масив, Бортничі",
    prices_note: "Ціни орієнтовні й будуть уточнені до запуску.",
  };
  await db.insert(s.settings)
    .values(Object.entries(defaults).map(([key, value]) => ({ key, value })))
    .onConflictDoNothing();

  const [{ u }] = await db.select({ u: sql<number>`count(*)::int` }).from(s.users);
  if (u === 0) {
    const email = process.env.ADMIN_EMAIL ?? "admin@poruch.local";
    const password = process.env.ADMIN_PASSWORD ?? (process.env.NODE_ENV === "production" ? "" : "poruch-admin");
    if (!password) {
      // Сайт має працювати й без адміністратора: лише попереджаємо в логах.
      console.error("ADMIN_PASSWORD is not set: the first admin was not created");
      return;
    }
    await db.insert(s.users).values({
      email: email.toLowerCase(), name: "Адміністратор", role: "admin",
      passwordHash: await bcrypt.hash(password, 10),
    });
  }
}
