import "server-only";
import { keyAllowed } from "../domain/billing-rules";

// True only when STRIPE_MODE is "test" and STRIPE_SECRET_KEY is a test key. Live mode needs Kinnon's yes.
export function stripeReady(): boolean {
  return keyAllowed(process.env.STRIPE_SECRET_KEY, process.env.STRIPE_MODE);
}
