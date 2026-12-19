// Plans and Billing: public door, safe to import anywhere (also from screens that run on the phone).
// Server-only parts (Stripe calls, the webhook, plan loaders, the Plans page) are in server.ts.
export * from "./domain/plan-catalog";
export * from "@core/plans/replaces";
export {
  PLAN_SLUGS, checkoutSessionParams, dbErrorToResponse, formEncode, isInvoiceEvent, keyAllowed, parseCheckoutBody, safeOrigin,
  HANDLED_EVENTS, type CheckoutContext, type PaidPlan,
} from "./domain/billing-rules";
export * from "./domain/learn-pay";
export { StripeError } from "./domain/stripe-error";
export type { CheckoutSession } from "./domain/gift-checkout-session";
export { PLAN_KEYS, type MyPlan, type PlanKey } from "./domain/my-plan";
export { RENEWAL_TERMS_VERSION } from "./config/renewal-terms";
export { startCheckout } from "./services/start-checkout";
export { openBillingPortal } from "./services/open-billing-portal";
export { PlanPicker, type PaidInfo } from "./components/plan-picker";
export { ReplacesSection } from "./components/replaces-section";
export { FreeForEveryone } from "./components/free-for-everyone";
export { InviteEarnings } from "./components/invite-earnings";
export { manifest } from "./manifest";
