// Paying what you owe an event by test card: how it can be split, and which checkout sessions count.
export type PaySession = {
  id?: string; livemode?: boolean; payment_status?: string; amount_total?: number | null; currency?: string | null; metadata?: Record<string, string> | null; payment_intent?: string | { id?: string } | null;
};
export type EventPayment = { session: string; event: string; payer: string; cents: number; currency: string; intent: string | null };
export type PayVerdict = { ok: true; pay: EventPayment } | { ok: false; reason: "not_event" | "live_mode" | "not_paid" | "bad_data" };

export const PAY_KIND = "event_entry";
export const MIN_CENTS = 50; // the card company's own smallest charge
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only a paid test session for an event counts. A real card is refused here and again by the database. */
export function eventPayment(s: PaySession | null | undefined): PayVerdict {
  const m = s?.metadata ?? {};
  if (!s || m.kind !== PAY_KIND) return { ok: false, reason: "not_event" };
  if (s.livemode || !/^cs_test_[A-Za-z0-9]+$/.test(s.id ?? "")) return { ok: false, reason: "live_mode" };
  if (s.payment_status !== "paid") return { ok: false, reason: "not_paid" };
  // The card fee is HorseGPT's, not the show's: only what is left counts toward what the member owes.
  const fee = Number(m.fee_cents ?? 0), cents = (s.amount_total ?? 0) - fee;
  if (!UUID.test(m.event_id ?? "") || !UUID.test(m.payer_id ?? "") || !Number.isInteger(fee) || fee < 0 || !Number.isInteger(cents) || cents < 1) return { ok: false, reason: "bad_data" };
  return { ok: true, pay: { session: s.id ?? "", event: m.event_id ?? "", payer: m.payer_id ?? "", cents, currency: (s.currency || "usd").toLowerCase(), intent: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null } };
}

/** What HorseGPT adds to a card payment: hundredths of a percent of the amount, and a flat part. Both are Admin settings. */
export type CardFee = { percent: number; cents: number };
const PERCENT_WHOLE = 10_000;
export const cardFee = (cents: number, f: CardFee) => Math.round((cents * f.percent) / PERCENT_WHOLE) + f.cents;

export type Owes = { total_cents: number; paid_cents: number; payments: number };
export const leftToPay = (o: Owes) => Math.max(0, o.total_cents - o.paid_cents);
/** The amounts on offer: all of it, or an even part while there are parts left. The last part is always the rest. */
export function payChoices(o: Owes, partsMax: number): { parts: number; cents: number }[] {
  const left = leftToPay(o), partsLeft = partsMax - o.payments;
  if (left < MIN_CENTS) return [];
  const splits = Array.from({ length: Math.max(0, partsLeft - 1) }, (_, i) => i + 2).map((parts) => ({ parts, cents: Math.ceil(left / parts) })).filter((x) => x.cents >= MIN_CENTS && left - x.cents >= MIN_CENTS);
  return [{ parts: 1, cents: left }, ...splits];
}
