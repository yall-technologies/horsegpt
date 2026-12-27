// Runs the real door a card ticket is bought through, with the made-up Stripe of stripe-doors.mjs.
import { registerHooks } from "node:module";
import { one } from "./market-helpers.mjs";
import { asMe } from "./stripe-doors.mjs";

const BILLING = "../../../src/features/plans-billing/";
globalThis.ticketDoors = {
  ...(await import(`${BILLING}services/sale-takes-cards.ts`)), ...(await import(`${BILLING}services/open-seller-checkout.ts`)),
  ...(await import(`${BILLING}domain/billing-rules.ts`)), ...(await import("../../../lib/event-tickets.ts")),
  getTicket: (id) => one("select * from horsegpt.event_ticket_types where id = $1", [id]),
  db: async () => ({ userId: globalThis.stripeDoors.me }),
  redirect: (to) => { throw Object.assign(new Error("sent on"), { to }); },
};
const give = (names) => `export const { ${names} } = globalThis.ticketDoors;`;
const none = (names) => names.map((n) => `export const ${n} = undefined;`).join("");
const STAND_INS = {
  "next/cache": "export const revalidatePath = () => {};",
  "next/headers": "export const headers = async () => new Headers({ host: 'localhost:3000' });",
  "next/navigation": give("redirect"),
  "@/lib/auction": none(["parseDollars"]),
  "@/lib/care-dates": none(["isYmd", "zonedToUtc"]),
  "@/lib/event-media": "export const stripeTestReady = () => true;" + none(["isPinKind", "ticketProblems", "videoLink"]),
  "@/lib/event-tickets": give("ticketCheckoutParams"),
  "@/lib/timing-import": none(["parseTiming"]),
  "@core/config/tz": none(["getTz"]),
  "@core/data/db": give("db"),
  "@features/plans-billing": give("formEncode"),
  "@features/plans-billing/server": give("saleTakesCards, openSellerCheckout"),
  "@/lib/data/events-extra": give("getTicket") + none(["addClass", "addPin", "addStream", "addTicket", "applyProducer", "createEvent", "deletePin", "deleteStream", "deleteTicket",
    "discardUpload", "getEvent", "publishTiming", "removeStagedRow", "saveVisitInfo", "setEventStatus", "setMapPath", "setSaved", "setStreamLive", "stageTiming", "updateEvent", "uploadMedia"]),
};
registerHooks({
  resolve: (name, ctx, next) => (name in STAND_INS && ctx.parentURL?.endsWith("/event/actions.ts") ? { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true } : next(name, ctx)),
});
const { buyTicketAction } = await import("../../../app/(app)/event/actions.ts");

/** A member presses Buy. Answers the address they are sent to, or the words they see. */
export const pressBuy = (uid, ticket, qty = 1) => asMe(uid, async () => {
  const form = new FormData();
  form.set("ticket", ticket);
  form.set("qty", String(qty));
  try { return (await buyTicketAction(null, form)).message; } catch (e) { if (e.to) return e.to; throw e; }
});
