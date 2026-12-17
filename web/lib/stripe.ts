import "server-only";
import { isStripeTestKey } from "@/lib/community";

// Stripe Checkout in TEST MODE ONLY. Runs only when STRIPE_SECRET_KEY starts with sk_test_; otherwise every money
// screen says "Payments aren't switched on yet". No SDK: two plain HTTPS calls. STRIPE_API_BASE (optional) points the
// calls at a local stand-in for tests (scripts/mock-stripe.mjs); it defaults to Stripe itself.

export const stripeReady = () => isStripeTestKey(process.env.STRIPE_SECRET_KEY);
const base = () => (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");

async function call<T>(path: string, init: { method: "GET" | "POST"; form?: Record<string, string> }): Promise<T | null> {
  if (!stripeReady()) return null;
  try {
    const res = await fetch(`${base()}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        ...(init.form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      },
      body: init.form ? new URLSearchParams(init.form).toString() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      console.error(`[stripe] ${init.method} ${path}: ${res.status}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (e) {
    console.error(`[stripe] ${init.method} ${path}:`, (e as Error).message);
    return null;
  }
}

export type CheckoutSession = { id: string; url: string | null; payment_status: string; amount_total: number | null; metadata: Record<string, string> | null };

/** A one-off Checkout payment (a gift). Returns null if payments are off or Stripe said no. */
export function createCheckout(o: { amountCents: number; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string> }) {
  const form: Record<string, string> = {
    mode: "payment",
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(o.amountCents),
    "line_items[0][price_data][product_data][name]": o.name.slice(0, 120),
    submit_type: "donate",
  };
  for (const [k, v] of Object.entries(o.metadata)) form[`metadata[${k}]`] = v;
  return call<CheckoutSession>("/v1/checkout/sessions", { method: "POST", form });
}

export function getCheckout(id: string) {
  if (!/^[A-Za-z0-9_]{6,200}$/.test(id)) return Promise.resolve(null);
  return call<CheckoutSession>(`/v1/checkout/sessions/${id}`, { method: "GET" });
}
