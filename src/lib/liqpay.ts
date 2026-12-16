import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

export const CHECKOUT_URL = "https://www.liqpay.ua/api/3/checkout";
const API_URL = process.env.LIQPAY_API_URL ?? "https://www.liqpay.ua/api/request";

export const liqpayEnabled = () => !!(process.env.LIQPAY_PUBLIC_KEY && process.env.LIQPAY_PRIVATE_KEY);
export const liqpaySandbox = () => process.env.LIQPAY_SANDBOX === "1";

/** signature = base64(sha1(private_key + data + private_key)) — за документацією LiqPay. */
export function sign(data: string) {
  const pk = process.env.LIQPAY_PRIVATE_KEY ?? "";
  return createHash("sha1").update(pk + data + pk).digest("base64");
}

export function verify(data: string, signature: string) {
  const a = Buffer.from(sign(data)), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function encode(params: Record<string, unknown>) {
  const data = Buffer.from(JSON.stringify({
    version: 3, public_key: process.env.LIQPAY_PUBLIC_KEY, ...(liqpaySandbox() ? { sandbox: 1 } : {}), ...params,
  })).toString("base64");
  return { data, signature: sign(data) };
}

export function decode<T = Record<string, unknown>>(data: string): T {
  return JSON.parse(Buffer.from(data, "base64").toString("utf8")) as T;
}

/** Серверний запит до API (напр. скасування підписки). */
export async function api<T = Record<string, unknown>>(params: Record<string, unknown>): Promise<T | null> {
  if (!liqpayEnabled()) return null;
  const { data, signature } = encode(params);
  try {
    const r = await fetch(API_URL, {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ data, signature }), signal: AbortSignal.timeout(10000),
    });
    return (await r.json()) as T;
  } catch (e) {
    console.error("liqpay api", e);
    return null;
  }
}

/** Формат дати LiqPay: "YYYY-MM-DD HH:mm:ss" в UTC. */
export function lpDate(d: Date) {
  return d.toISOString().replace("T", " ").slice(0, 19);
}

export type Callback = {
  action?: string; status: string; order_id: string; payment_id?: number | string;
  amount?: number; currency?: string; err_code?: string; err_description?: string;
};

/** Статуси, що означають фактично зараховані гроші. */
export function isPaid(status: string) {
  return status === "success" || status === "subscribed" || (status === "sandbox" && liqpaySandbox());
}

export function addMonth(from: Date) {
  const d = new Date(from);
  d.setMonth(d.getMonth() + 1);
  return d;
}
