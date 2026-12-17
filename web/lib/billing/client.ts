"use client";

// Browser helpers for the Plans screen and Me > Plan. They call the server routes and send the member to
// Stripe's own pages (TEST MODE). Card numbers never touch HorseGPT.
export const RENEWAL_TERMS_VERSION = "2026-12-16-test";

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

// consentText = the exact renewal wording shown next to the unticked box (BIL-14).
export async function startCheckout(opts: {
  plan: "starter" | "plus" | "pro" | "max" | "business";
  interval: "month" | "year";
  seats?: number;
  consentText: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/billing/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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

export async function openBillingPortal(): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/billing/portal", { method: "POST" });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) return { ok: false, error: json.error ?? "Could not open billing." };
  window.location.assign(json.url);
  return { ok: true };
}
