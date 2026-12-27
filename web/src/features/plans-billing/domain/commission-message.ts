import { billPaidWithMoney, checkoutSale } from "./checkout-sale";
import { learnKind } from "./learn-pay";

type Notice = { id: string; type: string; data: { object: Record<string, unknown> } };
export type CommissionMessage = { kind: "sale_paid" | "subscription_renewed" | "refund" | "chargeback"; ref: string; key: string };

/**
 * What the second Stripe door tells the commission system about a notice, or null when it isn't this door's to tell.
 * Every payment is told once. The first door (/api/stripe/webhook) tells the ones it keeps books for, with the amounts and
 * the people above the buyer: plan bills, Learn, and all refunds and chargebacks on our own Stripe account.
 * This door tells the rest: one-time checkouts the first door has no line for, and everything on a connected seller's account.
 */
export function commissionMessage(event: Notice, account: string | undefined): CommissionMessage | null {
  const o = event.data.object;
  const checkout = checkoutSale(event);
  if (checkout && typeof checkout === "object") {
    // A subscription is counted by its bills, the first one too, so the checkout that starts it is not a second sale.
    if (o.mode === "subscription") return null;
    if (!account && learnKind(o.metadata as Record<string, string> | null)) return null;
    return { kind: "sale_paid", ref: checkout.sale, key: `stripe:${checkout.sale}` };
  }
  if (!account) return null;
  const ref = typeof o.id === "string" ? o.id : event.id;
  if (billPaidWithMoney(event)) return { kind: "subscription_renewed", ref, key: `stripe:${ref}` };
  // One charge can be given back in parts, each with its own notice, so a refund is named by the notice.
  if (event.type === "charge.refunded") return { kind: "refund", ref: event.id, key: `refund-${event.id}` };
  if (event.type === "charge.dispute.created") return { kind: "chargeback", ref, key: `cb-${ref}` };
  return null;
}
