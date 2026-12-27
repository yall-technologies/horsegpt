import "server-only";
import { formEncode } from "../domain/billing-rules";
import { giftCheckoutParams, type GiftPage } from "../domain/gift-checkout-params";
import type { CheckoutSession } from "../domain/gift-checkout-session";
import { giftStripeCall } from "./gift-stripe-call";

/** A one-off Checkout payment (a gift). Returns null if payments are off or Stripe said no. */
export function createGiftCheckout(o: GiftPage) {
  return giftStripeCall<CheckoutSession>("/v1/checkout/sessions", { method: "POST", form: Object.fromEntries(new URLSearchParams(formEncode(giftCheckoutParams(o)))) });
}
