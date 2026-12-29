import "server-only";
import { isStripeTestKey } from "@/lib/community";

// Stripe Checkout in TEST MODE ONLY. Runs only when STRIPE_SECRET_KEY starts with sk_test_; otherwise every money
// screen says "Payments aren't switched on yet". No SDK: two plain HTTPS calls. STRIPE_API_BASE (optional) points the
// calls at a local stand-in for tests (scripts/mock-stripe.mjs); it defaults to Stripe itself.

const BARE_15_000 = 15_000;
const base = () => (process.env.STRIPE_API_BASE || "https://api.stripe.com").replace(/\/$/, "");

export async function giftStripeCall<T>(path: string, init: { method: "GET" | "POST"; form?: Record<string, string> }): Promise<T | null> {
  if (!isStripeTestKey(process.env.STRIPE_SECRET_KEY)) return null;
  try {
    const res = await fetch(`${base()}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        ...(init.form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      },
      body: init.form ? new URLSearchParams(init.form).toString() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(BARE_15_000),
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
