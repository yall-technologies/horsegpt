// Runs the real doors that stop a seller without Stripe saying anything: staff put a member on hold, a member closes their
// account, and the timer that looks for card pages left open. With the made-up Stripe of stripe-doors.mjs.
import { registerHooks } from "node:module";
import { asMe } from "./stripe-doors.mjs";

const SRC = "../../../src/features/", SECRET = "made_up_timer";
globalThis.stopDoors = await import(`${SRC}plans-billing/services/close-stopped-sales-soon.ts`);
const STAND_INS = {
  "next/navigation": "export const notFound = undefined;",
  "@core/data/safe": "export const isMissing = () => false; export const loadRows = undefined;",
  "../domain/parent-data-shared": "export const said = (error, words) => words;",
  "@features/plans-billing/server": "export const { closeStoppedSalesSoon } = globalThis.stopDoors;",
};
const DOORS = ["/admin-support/server/admin.ts", "/accounts-signin/services/close-my-account.ts"];
registerHooks({
  resolve: (name, ctx, next) => (name in STAND_INS && DOORS.some((d) => ctx.parentURL?.endsWith(d)) ? { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true } : next(name, ctx)),
});
const { setMemberStatus } = await import(`${SRC}admin-support/server/admin.ts`);
const { closeMyAccount } = await import(`${SRC}accounts-signin/services/close-my-account.ts`);
const { sellerPagesCronGet } = await import(`${SRC}plans-billing/services/seller-pages-cron.ts`);

/** What the app does once its answer is on the way. */
async function afterwards() {
  for (const what of globalThis.stripeDoors.later.splice(0)) await what();
}
/** Staff change a member's status on the member's admin page. */
export async function pressStatus(staff, uid, status) {
  const said = await asMe(staff, () => setMemberStatus(uid, status, "Trying the hold"));
  await afterwards();
  return said;
}
export async function pressCloseMyAccount(uid) {
  const said = await asMe(uid, () => closeMyAccount(null));
  await afterwards();
  return said;
}
/** The timer calls, with its own secret unless another is given. */
export async function timer(secret = SECRET) {
  process.env.CRON_SECRET = SECRET;
  const res = await sellerPagesCronGet(new Request("http://localhost/api/cron/seller-pages", { headers: { authorization: `Bearer ${secret}` } }));
  return { status: res.status, ...(await res.json()) };
}
