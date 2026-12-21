"use client";

// Browser helpers for the Plans screen and Me > Plan. They call the server routes and send the member to
// Stripe's own pages (TEST MODE). Card numbers never touch HorseGPT.
import { RENEWAL_TERMS_VERSION } from "../config/renewal-terms";
import { sha256Hex } from "../domain/sha256-hex";

// consentText = the exact renewal wording shown next to the unticked box (BIL-14).
export async function startCheckout(opts: {
  plan: "starter" | "plus" | "pro" | "max" | "business";
  interval: "month" | "year";
  seats?: number;
  consentText: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({
      plan: opts.plan,
      interval: opts.interval,
      seats: opts.seats ?? 1,
      consent: true,
      termsVersion: RENEWAL_TERMS_VERSION,
      consentHash: await sha256Hex(opts.consentText),
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) return { ok: false, error: json.error ?? "Checkout could not start." };
  window.location.assign(json.url);
  return { ok: true };
}
