// A made-up Stripe that opens card pages, closes them and takes payments on them, so a test can see whose account the money went to.
import { evt, rid } from "./billing_admin-helpers.mjs";
import { notice, stripeHas, StripeError } from "./stripe-doors.mjs";

const PAY = "https://checkout.stripe.test/";
/** Starts afresh. `opened`: every page, in order. `told`: what Stripe was told about a seller's account. */
export function cardPages() {
  const opened = [], byKey = new Map();
  stripeHas("/checkout/sessions", (params, key) => {
    if (byKey.has(key)) return byKey.get(key);
    const id = rid("cs_test_"), page = { id, url: PAY + id, status: "open", params, key };
    byKey.set(key, page);
    opened.push(page);
    stripeHas(`/checkout/sessions/${id}`, () => ({ ...page, url: page.status === "open" ? page.url : null }));
    stripeHas(`/checkout/sessions/${id}/expire`, () => {
      if (page.status !== "open") throw new StripeError("Only open pages can be closed", 400);
      page.status = "expired";
      return page;
    });
    return page;
  });
  return opened;
}
/** What Stripe was asked to do with the money on this page. */
export const money = ({ params: p }) => {
  const d = p.payment_intent_data ?? p.subscription_data ?? {};
  return { to: d.transfer_data?.destination, seller: d.on_behalf_of, fee: d.application_fee_amount ?? d.application_fee_percent };
};
const total = (p) => p.line_items.reduce((sum, l) => sum + l.quantity * l.price_data.unit_amount, 0);

/** The page as Stripe describes it once it is paid. */
export function paidPage(page) {
  page.status = "complete";
  const { params: p, id } = page;
  page.intent ??= rid("pi_");
  return { id, object: "checkout.session", mode: p.mode, livemode: false, payment_status: "paid", amount_total: total(p), currency: "usd", metadata: p.metadata, client_reference_id: p.client_reference_id, payment_intent: page.intent, ...page.extra };
}
/** The buyer pays, and Stripe tells both doors, twice each. Refused when the page was closed. Answers what the first door said. */
export async function pay(page) {
  if (page.status !== "open") return "closed";
  const [first] = await notice(evt("checkout.session.completed", paidPage(page)));
  return first.result ?? first.error;
}
