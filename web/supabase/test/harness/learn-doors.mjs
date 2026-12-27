// Runs the real doors a paid Learn sale goes through (buy an item, join a creator) with the made-up Stripe of stripe-doors.mjs.
import { registerHooks } from "node:module";
import { asMe } from "./stripe-doors.mjs";

const BILLING = "../../../src/features/plans-billing/";
const { saleTakesCards } = await import(`${BILLING}services/sale-takes-cards.ts`);
const { openSellerCheckout } = await import(`${BILLING}services/open-seller-checkout.ts`);
globalThis.learnDoors = { ...(await import(`${BILLING}domain/billing-rules.ts`)), ...(await import(`${BILLING}domain/learn-pay.ts`)), saleTakesCards, openSellerCheckout };
const STAND_INS = {
  "@features/plans-billing/server": "export const { saleTakesCards, openSellerCheckout } = globalThis.learnDoors; export const stripeReady = () => true; export const stripe = (...a) => globalThis.stripeDoors.stripe(...a);",
  "@features/plans-billing": "export const { safeOrigin, isId, learnUrls, membershipCheckoutParams, problemCode, purchaseCheckoutParams, safeLearnPath, withParam } = globalThis.learnDoors;",
};
registerHooks({
  resolve: (name, ctx, next) => (name in STAND_INS ? { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true } : next(name, ctx)),
});
const doors = { buy: await import("../../../app/api/learn/buy/route.ts"), join: await import("../../../app/api/learn/join/route.ts") };

/** A member presses Buy or Join. Answers the address they are sent to. */
export const pressLearn = (uid, door, form) => asMe(uid, async () =>
  (await doors[door].POST(new Request(`http://localhost/api/learn/${door}`, { method: "POST", body: new URLSearchParams(form) }))).headers.get("location"));
