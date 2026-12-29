import "server-only";
import { isStripeTestKey } from "@/lib/community";
import { PaymentError, type CheckoutPage, type NoticeDoor, type PaymentProvider } from "../domain/payment-provider";
import { refundOnce } from "../domain/refund-once";
import { giftStripeCall } from "./gift-stripe-call";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";

const GONE = 404;

/** Card payments through Stripe, in TEST MODE only: both clients under this refuse any other key. */
export const stripePayments: PaymentProvider = {
  name: "stripe",
  ready: stripeReady,
  quickReady: () => isStripeTestKey(process.env.STRIPE_SECRET_KEY),

  openCheckout: (order, onceKey) => stripe<CheckoutPage>("POST", "/checkout/sessions", order, onceKey),
  getCheckout: <T>(id: string, withParts?: string[]) => stripe<T>("GET", `/checkout/sessions/${id}`, withParts ? { expand: withParts } : {}),
  openQuickCheckout: <T>(form: Record<string, string>) => giftStripeCall<T>("/v1/checkout/sessions", { method: "POST", form }),
  getQuickCheckout: <T>(id: string) => giftStripeCall<T>(`/v1/checkout/sessions/${id}`, { method: "GET" }),

  addCustomer: (who, onceKey) => stripe<{ id: string }>("POST", "/customers", who, onceKey),
  openAccountPage: (customer, returnTo) => stripe<{ url: string }>("POST", "/billing_portal/sessions", {
    customer, return_url: returnTo,
    ...(process.env.STRIPE_PORTAL_CONFIG_ID ? { configuration: process.env.STRIPE_PORTAL_CONFIG_ID } : {}),
  }),
  getSubscription: <T>(id: string) => stripe<T>("GET", `/subscriptions/${id}`),
  async endSubscription(id) {
    try {
      await stripe("DELETE", `/subscriptions/${id}`);
    } catch (e) {
      if (!(e instanceof PaymentError && e.status === GONE)) throw e;
    }
  },

  async releaseHold(id) {
    try {
      await stripe("POST", `/payment_intents/${id}/cancel`, {}, `hg-hold-release-${id}`);
      return true;
    } catch {
      // Already let go (the bank's 7 days ran out, or another visit did it).
      return (await stripe<{ status: string }>("GET", `/payment_intents/${id}`)).status === "canceled";
    }
  },
  refund: (job) => refundOnce(stripe, job),

  getPrice: (id) => stripe<{ livemode?: boolean }>("GET", `/prices/${encodeURIComponent(id)}`),
  noticeDoors: async (most) => (await stripe<{ data?: NoticeDoor[] }>("GET", "/webhook_endpoints", { limit: most })).data ?? null,
};
