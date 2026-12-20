import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { getDb, schema as s } from "@/db";
import type { AccessLevel } from "@/db/schema";
import { secret } from "./auth";

export const FAMILY_COOKIE = "poruch_family";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 днів: родичі заходять з телефону

export type FamilySession = { relativeId: number; name: string };

export async function createFamilySession(f: FamilySession) {
  const token = await new SignJWT({ ...f, kind: "family" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(`${MAX_AGE}s`).sign(secret());
  (await cookies()).set(FAMILY_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE,
  });
}

export async function deleteFamilySession() {
  (await cookies()).delete(FAMILY_COOKIE);
}

export async function getFamilySession(): Promise<FamilySession | null> {
  const token = (await cookies()).get(FAMILY_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.kind !== "family") return null;
    return { relativeId: Number(payload.relativeId), name: String(payload.name) };
  } catch {
    return null;
  }
}

/** Родич має бути активним; перевіряється в базі, щоб вимкнений доступ діяв одразу. */
export async function requireRelative(): Promise<FamilySession> {
  const f = await getFamilySession();
  if (!f) redirect("/cabinet/login");
  const db = await getDb();
  const [r] = await db.select({ active: s.relatives.active }).from(s.relatives).where(eq(s.relatives.id, f.relativeId));
  if (!r?.active) redirect("/cabinet/login");
  return f;
}

/** Пацієнти, до яких родич має доступ. */
export async function familyPatients(relativeId: number) {
  const db = await getDb();
  return db.select({ p: s.patients, relation: s.patientRelatives.relation, pkg: s.packages.name })
    .from(s.patientRelatives)
    .innerJoin(s.patients, eq(s.patients.id, s.patientRelatives.patientId))
    .leftJoin(s.packages, eq(s.packages.id, s.patients.packageId))
    .where(eq(s.patientRelatives.relativeId, relativeId));
}

export async function canSeePatient(relativeId: number, patientId: number) {
  const db = await getDb();
  const [r] = await db.select({ x: s.patientRelatives.patientId }).from(s.patientRelatives)
    .where(and(eq(s.patientRelatives.relativeId, relativeId), eq(s.patientRelatives.patientId, patientId)));
  return !!r;
}

/** Рівень доступу родича до пацієнта за згодою (null — немає доступу взагалі). */
export async function accessLevel(relativeId: number, patientId: number): Promise<AccessLevel | null> {
  const db = await getDb();
  const [r] = await db.select({ level: s.patientRelatives.accessLevel }).from(s.patientRelatives)
    .where(and(eq(s.patientRelatives.relativeId, relativeId), eq(s.patientRelatives.patientId, patientId)));
  return r?.level ?? null;
}

export const ACCESS_LEVELS: Record<AccessLevel, string> = {
  visit: "Лише факт і дата візиту",
  summary: "Самопочуття й показники",
  full: "Повний звіт (діагнози, ліки, призначення)",
};
