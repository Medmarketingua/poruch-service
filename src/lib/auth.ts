import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "poruch_session";
const MAX_AGE = 60 * 60 * 12; // 12 годин

export type Role = "admin" | "doctor" | "nurse";
export type Session = { userId: number; name: string; role: Role };

export function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) {
    if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
    return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret");
  }
  return new TextEncoder().encode(s);
}

export async function createSession(s: Session) {
  const token = await new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: MAX_AGE,
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return { userId: Number(payload.userId), name: String(payload.name), role: payload.role as Role };
  } catch {
    return null;
  }
}

/** Перевірка доступу на сервері. Викликати в кожній сторінці та дії адмінки. */
export async function requireUser(roles: Role[] = ["admin"]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (!roles.includes(s.role)) redirect("/admin?denied=1");
  return s;
}
