import "server-only";
import { recordPayment } from "../data/event-pay";
import type { Svc } from "../data/service";
import { eventPayment, type PaySession } from "../domain/event-payment";

type StripeEvent = { type: string; data: { object: Record<string, unknown> } };

/** The card company's own message: a payment or its full refund. Null when it isn't about an event entry. */
export async function handleEventPayment(svc: Svc, event: StripeEvent): Promise<string | null> {
  if (event.type === "checkout.session.completed") {
    const v = eventPayment(event.data.object as PaySession);
    if (!v.ok) return v.reason === "not_event" ? null : `event_entry_${v.reason}`;
    return (await recordPayment(svc, v.pay)) ? "event_entry_recorded" : "event_entry_duplicate";
  }
  const intent = event.data.object.payment_intent;
  if (event.type !== "charge.refunded" || typeof intent !== "string" || event.data.object.refunded !== true) return null;
  const { data, error } = await svc.rpc("refund_event_payment", { p_payment_intent: intent });
  if (error) throw new Error(`refund_event_payment: ${error.message}`);
  return Number(data) > 0 ? "event_entry_refunded" : null;
}
