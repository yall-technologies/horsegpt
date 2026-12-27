// Runs the real door a barn or vet bill is paid through, with the made-up Stripe of stripe-doors.mjs.
import { randomUUID } from "node:crypto";
import { registerHooks } from "node:module";
import { call, one, q, run } from "./market-helpers.mjs";
import { asMe } from "./stripe-doors.mjs";

const { toInvoice } = await (async () => {
  registerHooks({ resolve: (name, ctx, next) => (ctx.parentURL?.endsWith("/lib/data/invoices.ts") && !name.includes("lib/invoices") ? { url: `data:text/javascript,${encodeURIComponent("export const db = undefined, savedError = undefined, friendly = undefined, isMissing = undefined, loadRows = undefined;")}`, shortCircuit: true } : next(name, ctx)) });
  return import("../../../lib/data/invoices.ts");
})();
const me = () => globalThis.stripeDoors.me;
globalThis.billDoors = {
  getMyBill: async (id) => {
    const [bill] = await call(me(), "select * from horsegpt.client_invoices where id = $1 and client_user_id = $2", [id, me()]);
    return bill ? toInvoice({ ...bill, invoice_lines: await call(me(), "select * from horsegpt.invoice_lines where invoice_id = $1 order by description", [id]) }) : null;
  },
  pageNames: async () => new Map(),
  pagesTakingCards: async (ids) => new Set((await run(me(), "bill_takes_cards", ids[0])) ? ids : []),
};
const DATA = "export const { getMyBill, pageNames, pagesTakingCards } = globalThis.billDoors;";
registerHooks({
  resolve: (name, ctx, next) => (name === "@/lib/data/invoices" ? { url: `data:text/javascript,${encodeURIComponent(DATA)}`, shortCircuit: true } : next(name, ctx)),
});
const { invoiceCheckoutRoute } = await import("../../../src/features/plans-billing/services/invoice-checkout-route.ts");

/** A bill from this member's barn or practice page, sent to `client`: board and a farrier visit, $450.00 in all. */
export async function sentBill(owner, client, kind = "farm") {
  const page = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, $2, 'Sample Page', $3) returning id", [owner, kind, `sample-${randomUUID()}`])).id;
  await q("set local session_replication_role = replica"); // the client isn't put on the page's team first
  const id = (await one("insert into horsegpt.client_invoices (barn_id, client_user_id, created_by, status, due_on) values ($1, $2, $3, 'sent', current_date + 10) returning id", [page, client, owner])).id;
  await q("set local session_replication_role = origin");
  await q("insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'Board', 40000), ($1, 'Farrier visit', 5000)", [id]);
  return { id, page };
}
/** The client presses Pay by card. Answers the address they are sent to. */
export const pressPay = (uid, invoice) => asMe(uid, async () =>
  (await invoiceCheckoutRoute(new Request("http://localhost/api/billing/invoice-checkout", { method: "POST", body: new URLSearchParams({ invoice }) }))).headers.get("location"));
