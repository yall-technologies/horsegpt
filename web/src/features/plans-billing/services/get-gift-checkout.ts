import "server-only";
import type { CheckoutSession } from "../domain/gift-checkout-session";
import { giftStripeCall } from "./gift-stripe-call";

export function getGiftCheckout(id: string) {
  if (!/^[A-Za-z0-9_]{6,200}$/.test(id)) return Promise.resolve(null);
  return giftStripeCall<CheckoutSession>(`/v1/checkout/sessions/${id}`, { method: "GET" });
}
