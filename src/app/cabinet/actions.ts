"use server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema as s } from "@/db";
import { createFamilySession, deleteFamilySession } from "@/lib/family-auth";

const attempts = new Map<string, { n: number; until: number }>();

export async function familyLogin(_prev: { error?: string; email?: string }, fd: FormData): Promise<{ error?: string; email?: string }> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const a = attempts.get(email);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "Забагато спроб. Спробуйте через 10 хвилин.", email };
  const db = await getDb();
  const [r] = await db.select().from(s.relatives).where(eq(s.relatives.email, email));
  if (!r || !r.active || !(await bcrypt.compare(password, r.passwordHash))) {
    attempts.set(email, { n: (a && a.until > Date.now() ? a.n : 0) + 1, until: Date.now() + 10 * 60_000 });
    return { error: "Невірний email або пароль", email };
  }
  attempts.delete(email);
  await db.update(s.relatives).set({ lastLoginAt: new Date() }).where(eq(s.relatives.id, r.id));
  await createFamilySession({ relativeId: r.id, name: r.name });
  redirect("/cabinet");
}

export async function familyLogout() {
  await deleteFamilySession();
  redirect("/cabinet/login");
}
