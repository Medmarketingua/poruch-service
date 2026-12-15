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
