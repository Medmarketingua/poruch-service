"use server";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { notifyNewLead } from "@/lib/notify";

const LeadSchema = z.object({
  name: z.string().trim().min(2, "Вкажіть ім'я").max(120),
  country: z.string().trim().max(80).default(""),
  contact: z.string().trim().min(5, "Вкажіть телефон або нік у месенджері").max(120),
  relation: z.string().trim().max(60).default(""),
  area: z.string().trim().max(80).default(""),
  packageId: z.coerce.number().int().positive().optional().catch(undefined),
  note: z.string().trim().max(2000).default(""),
  consent: z.literal("on", { error: "Потрібна згода на обробку даних" }),
});

export type LeadState = { ok: boolean; errors?: Record<string, string>; values?: Record<string, string>; id?: number };

export async function submitLead(_prev: LeadState, fd: FormData): Promise<LeadState> {
  // Пастка для ботів: приховане поле має бути порожнім.
  if (String(fd.get("website") ?? "") !== "") return { ok: true };

  const raw = Object.fromEntries(fd.entries());
  if (raw.packageId === "") delete raw.packageId;
  const parsed = LeadSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    // Повертаємо введене, бо React скидає форму після дії.
    const values = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, String(v)]));
    return { ok: false, errors, values };
  }
  const { consent, ...v } = parsed.data;
  const db = await getDb();
  const [row] = await db.insert(s.leads).values({ ...v, consent: consent === "on" }).returning({ id: s.leads.id });
  await notifyNewLead(row.id);
  return { ok: true, id: row.id };
}
