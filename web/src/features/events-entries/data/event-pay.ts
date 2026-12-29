import "server-only";
import { stripeTestReady } from "@/lib/event-media";
import type { EventPayment } from "../domain/event-payment";
import type { Svc } from "./service";

// Card payments to an event, in the card company's TEST mode only. The key is used in place and never saved or shown.
export const CHECKOUT_API = "https://api.stripe.com/v1/checkout/sessions";
export const testKey = () => (stripeTestReady(process.env.STRIPE_SECRET_KEY) ? process.env.STRIPE_SECRET_KEY : null);
export const cardReady = () => Boolean(testKey());

/** True when it was saved now, false when this payment was already there. */
export async function recordPayment(svc: Svc, p: EventPayment): Promise<boolean> {
  const { data, error } = await svc.rpc("record_event_payment", { p_session: p.session, p_event: p.event, p_payer: p.payer, p_amount_cents: p.cents, p_currency: p.currency, p_payment_intent: p.intent });
  if (error) throw new Error(`record_event_payment: ${error.message}`);
  return data === true;
}
