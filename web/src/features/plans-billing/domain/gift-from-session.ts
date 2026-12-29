export type GiftSession = { id?: string; payment_status?: string; amount_total?: number | null; payment_intent?: unknown; metadata?: Record<string, string> | null };
export type PaidGift = { gift: string; session: string; cents: number; intent?: string };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** A bank debit is paid days after the Checkout ends, and Stripe says so with its own notice. Our own books read it as the finished Checkout it is. */
export const paidLate = <E extends { type: string }>(event: E): E =>
  event.type === "checkout.session.async_payment_succeeded" ? { ...event, type: "checkout.session.completed" } : event;

/** The paid gift in a finished Checkout, "unpaid" when the money hasn't arrived, or null when it isn't a gift. */
export function giftFromSession(s: GiftSession): PaidGift | "unpaid" | null {
  const gift = s.metadata?.donation_id;
  if (!gift || !UUID.test(gift) || !s.id) return null;
  return s.payment_status === "paid" && typeof s.amount_total === "number" ? { gift, session: s.id, cents: s.amount_total, ...(typeof s.payment_intent === "string" ? { intent: s.payment_intent } : {}) } : "unpaid";
}
