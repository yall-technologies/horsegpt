import "server-only";
import type { CheckoutSession } from "../domain/gift-checkout-session";
import { giftStripeCall } from "./gift-stripe-call";

/** A one-off Checkout payment (a gift). Returns null if payments are off or Stripe said no. */
const BARE_120 = 120;
export function createGiftCheckout(o: { amountCents: number; name: string; successUrl: string; cancelUrl: string; metadata: Record<string, string> }) {
  const form: Record<string, string> = {
    mode: "payment",
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(o.amountCents),
    "line_items[0][price_data][product_data][name]": o.name.slice(0, BARE_120),
    submit_type: "donate",
  };
  for (const [k, v] of Object.entries(o.metadata)) form[`metadata[${k}]`] = v;
  return giftStripeCall<CheckoutSession>("/v1/checkout/sessions", { method: "POST", form });
}
