import "server-only";
import { giftIsPaid } from "../domain/gift-is-paid";
import { getGiftCheckout } from "./get-gift-checkout";
import { recordGift } from "./record-gift";

/** Asks Stripe about the session, then marks the gift paid. Only the server may mark one. False: not paid, or not known yet. */
export async function confirmGift(gift: { id: string; amount_cents: number }, session: string): Promise<boolean> {
  const paid = await getGiftCheckout(session);
  if (!giftIsPaid(paid, session, gift)) return false;
  const intent = typeof paid?.payment_intent === "string" ? { intent: paid.payment_intent } : {};
  const saved = await recordGift({ gift: gift.id, session, cents: gift.amount_cents, ...intent });
  if (!saved.ok) console.error("[gift] svc_gift_paid:", saved.problem);
  return saved.ok;
}
