import { isHoldSession } from "./card-hold";

type CheckoutNotice = { type: string; data: { object: Record<string, unknown> } };
type FinishedCheckout = { id?: string; payment_status?: string; metadata?: Record<string, string> | null };

/**
 * What a Checkout notice says about the money, or null when it isn't one we count.
 *  sale: Stripe says it was paid, at checkout or days later (a bank debit that cleared). Named by its Checkout, so it counts once.
 *  waiting: the checkout ended but no money came: a bank debit still clearing, a free start, or a hold on a card.
 *  failed: the bank debit bounced. It was never counted, so there is nothing to take back.
 */
export function checkoutSale(event: CheckoutNotice): { sale: string } | "waiting" | "failed" | null {
  if (event.type === "checkout.session.async_payment_failed") return "failed";
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return null;
  const s = event.data.object as FinishedCheckout;
  return s.id && s.payment_status === "paid" && !isHoldSession({ metadata: s.metadata ?? null }) ? { sale: s.id } : "waiting";
}
