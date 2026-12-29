import "server-only";
import type { PaymentProvider } from "../domain/payment-provider";
import { stripePayments } from "./stripe-payments";

// To add a card company: write its provider next to stripe-payments.ts, give it its own notice door, and name it here.
const PROVIDERS = [stripePayments];

/** The card company named in PAYMENT_PROVIDER; empty means Stripe. A wrong name stops payments instead of guessing. */
export function payments(): PaymentProvider {
  const name = process.env.PAYMENT_PROVIDER || stripePayments.name;
  const found = PROVIDERS.find((p) => p.name === name);
  if (!found) throw new Error(`PAYMENT_PROVIDER names a card company this app doesn't have: ${name}`);
  return found;
}
