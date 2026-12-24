import "server-only";
import { formEncode, keyAllowed } from "../domain/billing-rules";
import { StripeError } from "../domain/stripe-error";
import { patiently } from "../domain/patiently";

// Minimal Stripe REST client (no SDK). The secret key comes only from Vercel's STRIPE_SECRET_KEY.
// Refuses to run unless STRIPE_MODE is "test" and the key is a test key: live mode needs Kinnon's yes.
// STRIPE_API_BASE (optional, tests only) points the calls at a local stand-in; it still needs a test key and STRIPE_MODE=test.
const API = `${(process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "")}/v1`;

const ANSWER_MS = 10_000;

export async function stripe<T = Record<string, unknown>>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Record<string, unknown> = {},
  idempotencyKey?: string,
): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!keyAllowed(key, process.env.STRIPE_MODE)) throw new StripeError("Stripe is not set up for test mode", 503);
  const body = formEncode(params);
  const url = method === "GET" && body ? `${API}${path}?${body}` : `${API}${path}`;
  const res = await patiently(method === "GET" || Boolean(idempotencyKey), () => fetch(url, {
    signal: AbortSignal.timeout(ANSWER_MS),
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  }));
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: string } } & T;
  if (!res.ok) throw new StripeError(json.error?.message ?? `Stripe error ${res.status}`, res.status, json.error?.code);
  if ((json as { livemode?: boolean }).livemode === true) throw new StripeError("Live-mode object refused", 503);
  return json;
}
