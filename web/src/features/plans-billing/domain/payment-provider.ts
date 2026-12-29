import type { RefundJob } from "./refund-once.ts";
import type { StripeRefund } from "./refund-answer.ts";
import { StripeError } from "./stripe-error.ts";

// Everything the app asks of a card company. The app calls this interface; each card company has one provider behind it.
// Orders and answers keep today's shapes (the ones Stripe uses), so a second provider turns them into its own.
// Payment notices come in the other way, through each card company's own door (Stripe's: /api/stripe/webhook), and end in the same
// database functions whichever company sent them.

/** What a provider throws when the card company says no. `status` is 503 when card payments aren't set up. */
export { StripeError as PaymentError };

export type CheckoutPage = { id: string; url: string | null };
export type NoticeDoor = { url?: string; status?: string; enabled_events?: string[] };

export type PaymentProvider = {
  name: string;
  /** True when plans, bills, Learn and card holds can be paid for. */
  ready(): boolean;
  /** True when a ticket or a gift can be paid for. */
  quickReady(): boolean;

  /** Opens a payment page. The same `onceKey` never opens a second payment. */
  openCheckout(order: Record<string, unknown>, onceKey?: string): Promise<CheckoutPage>;
  /** Asks the card company itself what became of a payment page. `withParts` names the parts to send along whole. */
  getCheckout<T>(id: string, withParts?: string[]): Promise<T>;
  /** The same two for a ticket or a gift. They answer null instead of throwing, also when payments are off. */
  openQuickCheckout<T>(order: Record<string, string>): Promise<T | null>;
  getQuickCheckout<T>(id: string): Promise<T | null>;

  addCustomer(who: { email: string; metadata: Record<string, string> }, onceKey: string): Promise<{ id: string }>;
  /** The page where a member changes their card, gets receipts or cancels. */
  openAccountPage(customer: string, returnTo: string): Promise<{ url: string }>;
  getSubscription<T>(id: string): Promise<T>;
  /** Ends it now. One that is already gone counts as ended. */
  endSubscription(id: string): Promise<void>;

  /** Lets go of a card hold. True when nothing is held any more. */
  releaseHold(id: string): Promise<boolean>;
  /** One refund, never twice, however often the same job is asked. */
  refund(job: RefundJob): Promise<StripeRefund>;

  /** For the key check on test sites: does this price open, and where are payment notices sent? */
  getPrice(id: string): Promise<{ livemode?: boolean }>;
  noticeDoors(most: number): Promise<NoticeDoor[] | null>;
};
