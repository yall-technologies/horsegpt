// A hold on a bidder's card: a Stripe Checkout payment that is authorized and never captured. Pure rules, shared by the return page and the webhook.
export type HoldSession = {
  id: string; livemode?: boolean; metadata: Record<string, string> | null;
  payment_intent: { id: string; status: string; amount_capturable: number } | string | null;
};
export type HeldCard = { userId: string; auctionId: string; paymentIntent: string; cents: number };
const KIND = "auction_hold";

export const isHoldSession = (s: Pick<HoldSession, "metadata"> | null | undefined) => s?.metadata?.kind === KIND;

/** The hold a finished Checkout made, or null when the card wasn't held (still open, declined, let go, or not a hold at all). */
export function heldCard(s: HoldSession): HeldCard | null {
  const pi = s.payment_intent;
  if (!isHoldSession(s) || s.livemode === true || !pi || typeof pi === "string") return null;
  if (pi.status !== "requires_capture" || pi.amount_capturable <= 0) return null;
  const { user_id: userId, auction_id: auctionId } = s.metadata ?? {};
  return userId && auctionId ? { userId, auctionId, paymentIntent: pi.id, cents: pi.amount_capturable } : null;
}

export function cardHoldParams(o: { userId: string; auctionId: string; cents: number; saleTitle: string; returnUrl: string }) {
  const metadata = { kind: KIND, user_id: o.userId, auction_id: o.auctionId, app: "horsegpt" };
  return {
    mode: "payment",
    payment_method_types: ["card"],
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: o.cents, product_data: { name: `Card hold to bid: ${o.saleTitle}` } } }],
    payment_intent_data: { capture_method: "manual", metadata },
    custom_text: { submit: { message: "This is a hold, not a charge. It is let go when the sale ends." } },
    metadata,
    success_url: `${o.returnUrl}&hold={CHECKOUT_SESSION_ID}`,
    cancel_url: o.returnUrl,
  };
}
