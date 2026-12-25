import type { CheckoutSession } from "./gift-checkout-session";

const GIFT_CURRENCY = "usd";

/** True only when Stripe says this very session was paid, for this gift, in this amount. */
export function giftIsPaid(session: CheckoutSession | null, asked: string, gift: { id: string; amount_cents: number }): boolean {
  return session !== null && session.id === asked && session.payment_status === "paid"
    && session.metadata?.donation_id === gift.id
    && session.amount_total === gift.amount_cents && session.currency === GIFT_CURRENCY;
}
