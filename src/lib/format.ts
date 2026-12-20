const nf = new Intl.NumberFormat("uk-UA");

export function price(from: number, to?: number | null) {
  return to && to !== from ? `${nf.format(from)}–${nf.format(to)}` : nf.format(from);
}

export function dateTime(d: Date) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(d);
}

export const LEAD_STATUSES = {
  new: "Нова",
  contacted: "Зв'язались",
  consultation: "Огляд лікаря призначено",
  contract: "Договір",
  active: "Обслуговується",
  rejected: "Відмова",
} as const;
export type LeadStatus = keyof typeof LEAD_STATUSES;

export const ROLES = { admin: "Адміністратор", doctor: "Лікар", nurse: "Медсестра" } as const;

const TZ = "Europe/Kyiv";

function tzOffsetMs(d: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(d).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}

/** «2026-12-16T10:30» з поля datetime-local (київський час) → Date. */
export function kyivInputToDate(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const off = tzOffsetMs(new Date(guess));
  return new Date(guess - off);
}

/** Date → значення для datetime-local у київському часі. */
export function dateToKyivInput(d: Date | null | undefined): string {
  if (!d) return "";
  const k = new Date(d.getTime() + tzOffsetMs(d));
  return k.toISOString().slice(0, 16);
}

export function time(d: Date) {
  return new Intl.DateTimeFormat("uk-UA", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(d);
}

export function dayLong(d: Date) {
  return new Intl.DateTimeFormat("uk-UA", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(d);
}

export const PATIENT_STATUSES = { onboarding: "Підключення", active: "Обслуговується", paused: "Пауза", ended: "Завершено" } as const;
export const VISIT_STATUSES = { ok: "Стабільно", attention: "Потрібна увага", alert: "Тривога" } as const;

/* ---------- Дні для планування (рядок YYYY-MM-DD, київський час) ---------- */

export const kyivDay = (d: Date = new Date()) => d.toLocaleDateString("en-CA", { timeZone: TZ });

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400_000);
}

export function dayShort(day: string) {
  return new Intl.DateTimeFormat("uk-UA", { timeZone: "UTC", weekday: "short", day: "numeric", month: "2-digit" }).format(new Date(`${day}T12:00:00Z`));
}

export function dayTitle(day: string) {
  return new Intl.DateTimeFormat("uk-UA", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T12:00:00Z`));
}

export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const isHHMM = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export const TASK_STATUSES = {
  pool: "У пулі", planned: "Заплановано", en_route: "У дорозі", on_site: "На місці",
  done: "Завершено", missed: "Не відбувся", cancelled: "Скасовано",
} as const;
export type TaskStatus = keyof typeof TASK_STATUSES;
export const PRIORITIES = { urgent: "Терміново", high: "Високий", normal: "Звичайний" } as const;
export const SHIFT_KINDS = { shift: "Зміна", vacation: "Відпустка", sick: "Лікарняний", off: "Вихідний" } as const;
export const MISSED_REASONS = [
  "Пацієнта немає вдома", "Родина скасувала", "Госпіталізація", "Повітряна тривога",
  "Поломка авто / транспорт", "Захворіла медсестра", "Інше",
];
