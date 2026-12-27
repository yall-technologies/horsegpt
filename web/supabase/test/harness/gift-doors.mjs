// Runs the real door a gift to a fundraiser goes through, with the made-up Stripe of stripe-doors.mjs.
import { registerHooks } from "node:module";
import { asMe } from "./stripe-doors.mjs";

const BILLING = "../../../src/features/plans-billing/";
const { saleTakesCards } = await import(`${BILLING}services/sale-takes-cards.ts`);
const { openSellerCheckout } = await import(`${BILLING}services/open-seller-checkout.ts`);
const { parseDollars } = await import("../../../lib/community.ts");
const member = () => globalThis.stripeDoors.asMember;
const kept = ({ data, error }) => (error ? { ok: false, error: error.message } : { ok: true, id: data });
globalThis.giftDoors = {
  saleTakesCards, openSellerCheckout, parseDollars,
  giftPaymentsReady: () => true,
  createGiftCheckout: (o) => globalThis.stripeDoors.stripe("POST", "/checkout/sessions", o),
  getFundraiser: async (id) => ({ rows: [{ id, title: "Sample hay fund" }] }),
  startDonation: async (id, cents, show, message) => kept(await member().rpc("donation_start", { p_fundraiser: id, p_amount_cents: cents, p_show_name: show, p_message: message })),
  setDonationSession: async (id, session) => kept(await member().rpc("donation_set_session", { p_donation: id, p_session: session })),
  redirect: (to) => { throw Object.assign(new Error("sent on"), { to }); },
};
const give = (names) => `export const { ${names} } = globalThis.giftDoors;`;
const none = (names) => names.map((n) => `export const ${n} = undefined;`).join("");
const STAND_INS = {
  "next/cache": "export const revalidatePath = () => {};",
  "next/headers": "export const headers = async () => new Headers({ host: 'localhost:3000' });",
  "next/navigation": give("redirect"),
  "@/lib/community": give("parseDollars") + none(["DISCIPLINES", "isState", "parseHands", "splitList"]),
  "@/lib/data/community-board": give("getFundraiser, startDonation, setDonationSession")
    + none(["createFundraiser", "createListing", "deleteFundraiser", "deleteListing", "enquire", "myId", "myPages", "ownPhoto", "updateFundraiser", "updateListing"]),
  "@features/plans-billing/server": give("saleTakesCards, openSellerCheckout, giftPaymentsReady, createGiftCheckout"),
};
registerHooks({
  resolve: (name, ctx, next) => (name in STAND_INS ? { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true } : next(name, ctx)),
});
const { donateAction } = await import("../../../app/(app)/community/actions.ts");

/** A member presses Give now. Answers the address they are sent to, or the words they see. */
export const pressGive = (uid, fundraiser, amount = "25") => asMe(uid, async () => {
  const form = new FormData();
  form.set("id", fundraiser);
  form.set("amount", amount);
  try { return (await donateAction(null, form)).message; } catch (e) { if (e.to) return e.to; throw e; }
});
