// Featured (paid) listings: sorting, badges and prices. Pure functions, unit-tested in tests/unit/featured.test.mjs.
// Any listing screen can use sortFeaturedFirst() with the rows from horsegpt.featured_active(kind).

export type FeaturedLike = { featuredUntil: string | null; listedAt?: string | null };

/** Featured right now: has an end time still in the future. */
export function isFeatured(until: string | null | undefined, now: Date = new Date()): boolean {
  if (!until) return false;
  const t = Date.parse(until);
  return Number.isFinite(t) && t > now.getTime();
}

/** Featured items first (the one ending latest first), then the rest newest first. Doesn't change the input. */
export function sortFeaturedFirst<T extends FeaturedLike>(items: T[], now: Date = new Date()): T[] {
  return [...items].sort((a, b) => {
    const fa = isFeatured(a.featuredUntil, now), fb = isFeatured(b.featuredUntil, now);
    if (fa !== fb) return fa ? -1 : 1;
    if (fa && fb) return Date.parse(b.featuredUntil!) - Date.parse(a.featuredUntil!);
    return String(b.listedAt ?? "").localeCompare(String(a.listedAt ?? ""));
  });
}

/** Marks items featured from featured_active() rows (item id -> until). */
export function withFeatured<T extends { id: string }>(items: T[], active: { item_id: string; featured_until: string }[]): (T & { featuredUntil: string | null })[] {
  const m = new Map(active.map((a) => [a.item_id, a.featured_until]));
  return items.map((i) => ({ ...i, featuredUntil: m.get(i.id) ?? null }));
}

/** "Featured for 6 more days", "Featured until tonight". */
export function featuredLeft(until: string, now: Date = new Date()): string {
  const ms = Date.parse(until) - now.getTime();
  if (!(ms > 0)) return "Feature ended";
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return "Featured for less than a day more";
  return `Featured for ${days} more day${days === 1 ? "" : "s"}`;
}

export const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** Payments only run with a Stripe TEST key (sk_test_...). Anything else: payments aren't switched on. */
export function stripeTestKey(env: Record<string, string | undefined> = process.env): string | null {
  const k = env.STRIPE_SECRET_KEY;
  return k && k.startsWith("sk_test_") ? k : null;
}

/** The form body for a Stripe Checkout Session (one-time payment) for a placement. */
export function checkoutForm(o: { placementId: string; title: string; days: number; amountCents: number; origin: string }): URLSearchParams {
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("client_reference_id", o.placementId);
  f.set("metadata[placement_id]", o.placementId);
  f.set("metadata[kind]", "featured_listing");
  f.set("line_items[0][quantity]", "1");
  f.set("line_items[0][price_data][currency]", "usd");
  f.set("line_items[0][price_data][unit_amount]", String(o.amountCents));
  f.set("line_items[0][price_data][product_data][name]", `Featured listing, ${o.days} days: ${o.title}`.slice(0, 250));
  f.set("success_url", `${o.origin}/featured/return?p=${o.placementId}&session_id={CHECKOUT_SESSION_ID}`);
  f.set("cancel_url", `${o.origin}/featured?cancelled=1`);
  return f;
}

/** A Stripe session read back from Stripe counts as paid for this placement only when everything matches. */
export function sessionPaysFor(s: { id?: string; livemode?: boolean; payment_status?: string; client_reference_id?: string | null; amount_total?: number | null } | null,
  placementId: string, amountCents: number): boolean {
  return Boolean(s && s.id?.startsWith("cs_test_") && s.livemode === false && s.payment_status === "paid"
    && s.client_reference_id === placementId && s.amount_total === amountCents);
}
