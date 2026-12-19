"use client";

// Sends the member to Stripe's own customer portal (TEST MODE): card, receipts, plan changes, cancel.
export async function openBillingPortal(): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch("/api/billing/portal", { method: "POST" });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) return { ok: false, error: json.error ?? "Could not open billing." };
  window.location.assign(json.url);
  return { ok: true };
}
