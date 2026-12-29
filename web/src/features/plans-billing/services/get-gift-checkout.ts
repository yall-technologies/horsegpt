import "server-only";
import type { CheckoutSession } from "../domain/gift-checkout-session";
import { payments } from "./payments";

export function getGiftCheckout(id: string) {
  if (!/^[A-Za-z0-9_]{6,200}$/.test(id)) return Promise.resolve(null);
  return payments().getQuickCheckout<CheckoutSession>(id);
}
