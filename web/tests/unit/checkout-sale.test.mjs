// The second Stripe door counts a sale only when Stripe says the money came. Every event here is made up; nothing reaches Stripe or a database.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const SRC = new URL("../../src/", import.meta.url).href;
const SECRET = "whsec_made_up";
Object.assign(process.env, { STRIPE_WEBHOOK_SECRET: SECRET, STRIPE_MODE: "test", STRIPE_SECRET_KEY: "sk_test_made_up" });

// Stand-ins for the server-only pieces, so the real route runs from the signature to its answer.
const STAND_INS = {
  "server-only": "",
  "next/server": "export const NextResponse = { json: (body, init) => Response.json(body, init) };",
  "@core/supabase/service": "export const supabaseService = () => globalThis.madeUp.db;",
  "./stripe-request": "export const stripe = async () => globalThis.madeUp.stripe;",
  "@core/idempotency": "export const rememberIdempotency = async () => {};",
};
registerHooks({
  resolve(name, ctx, next) {
    if (name in STAND_INS) return { url: `data:text/javascript,${encodeURIComponent(STAND_INS[name])}`, shortCircuit: true };
    return next(name.startsWith(".") && ctx.parentURL?.startsWith(SRC) && !name.endsWith(".ts") ? `${name}.ts` : name, ctx);
  },
});
const { billPaidWithMoney, checkoutSale } = await import("../../src/features/plans-billing/domain/checkout-sale.ts");
const { stripeConnectWebhookRoute } = await import("../../src/features/plans-billing/services/stripe-connect-webhook-route.ts");

/** A database that keeps notices by event and the line of sales by its own key, as the real tables do. */
function madeUpDb() {
  const notices = new Map(), line = new Map();
  const from = () => ({
    select: () => ({ eq: (_c, id) => ({ maybeSingle: async () => ({ data: notices.get(id) ?? null }) }) }),
    insert: async (row) => (notices.has(row.event_id) ? { error: { code: "23505" } } : (notices.set(row.event_id, { id: row.event_id, ...row }), { error: null })),
    update: (change) => ({ eq: async (_c, id) => (Object.assign(notices.get(id), change), { error: null }) }),
  });
  const rpc = async (name, a) => {
    if (name === "lane4_webhook_fail") Object.assign(notices.get(a.p_id), { status: "failed" });
    else if (name === "svc_seller_account_known") return { data: a.p_account === "acct_madeup01", error: null };
    else if (globalThis.madeUp.down) return { error: { message: "the database is down" } };
    else if (!line.has(a.p_dedupe)) line.set(a.p_dedupe, a.p_kind);
    return { error: null };
  };
  return { from, rpc, notices, kinds: () => [...line.values()] };
}
const event = (id, type, object) => ({ id, type, livemode: false, data: { object } });
/** The same notice, from a connected seller's own Stripe account. */
const seller = (e) => ({ ...e, account: "acct_madeup01" });
const session = (payment_status, over = {}) => ({ id: "cs_test_1", payment_status, metadata: {}, ...over });

/** Stripe's own copy is `real`; `sent` is what the notice claims (the same unless a test says otherwise). */
async function send(real, sent = real) {
  globalThis.madeUp.stripe = real;
  const body = JSON.stringify(sent), t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", SECRET).update(`${t}.${body}`).digest("hex");
  const res = await stripeConnectWebhookRoute(new Request("http://localhost/api/webhooks/stripe", { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${v1}` } }));
  return { status: res.status, ...(await res.json()) };
}
beforeEach(() => { globalThis.madeUp = { db: madeUpDb(), down: false }; });
const counted = () => globalThis.madeUp.db.kinds();

test("a card payment counts once, when Stripe says it was paid", async () => {
  const paid = event("evt_paid01", "checkout.session.completed", session("paid"));
  assert.deepEqual(await send(paid), { status: 200, received: true, result: "platform" });
  assert.equal((await send(paid)).result, "duplicate");
  assert.deepEqual(counted(), ["sale_paid"]);
});

test("a bank debit waits at checkout and counts when it clears days later", async () => {
  assert.equal((await send(event("evt_ended1", "checkout.session.completed", session("unpaid")))).payment, "waiting");
  assert.deepEqual(counted(), []);
  assert.equal((await send(event("evt_clear1", "checkout.session.async_payment_succeeded", session("paid")))).status, 200);
  assert.deepEqual(counted(), ["sale_paid"]);
});

test("a bank debit that fails days later is never counted", async () => {
  await send(event("evt_ended2", "checkout.session.completed", session("unpaid")));
  const failed = await send(event("evt_fail02", "checkout.session.async_payment_failed", session("unpaid")));
  assert.deepEqual([failed.status, failed.payment], [200, "failed"]);
  assert.deepEqual(counted(), []);
  assert.equal(globalThis.madeUp.db.notices.get("evt_fail02").status, "processed");
});

test("two notices about one paid checkout count one sale, and two checkouts count two", async () => {
  await send(event("evt_first1", "checkout.session.completed", session("paid")));
  await send(event("evt_second", "checkout.session.async_payment_succeeded", session("paid")));
  assert.deepEqual(counted(), ["sale_paid"]);
  await send(event("evt_third1", "checkout.session.completed", session("paid", { id: "cs_test_2" })));
  assert.deepEqual(counted(), ["sale_paid", "sale_paid"]);
});

test("Stripe's own copy decides, not what the notice says", async () => {
  await send(event("evt_copy01", "checkout.session.completed", session("unpaid")), event("evt_copy01", "checkout.session.completed", session("paid")));
  assert.deepEqual(counted(), []);
});

test("a sale that couldn't be saved is asked for again, then counts once", async () => {
  const paid = event("evt_again1", "checkout.session.completed", session("paid"));
  globalThis.madeUp.down = true;
  assert.equal((await send(paid)).status, 500);
  assert.deepEqual(counted(), []);
  globalThis.madeUp.down = false;
  assert.equal((await send(paid)).status, 200);
  assert.deepEqual(counted(), ["sale_paid"]);
});

test("no money, no sale: a free start, a hold on a card, a missing or unknown status, a checkout with no name", () => {
  const read = (s) => checkoutSale(event("evt_x", "checkout.session.completed", s));
  assert.equal(read(session("no_payment_required")), "waiting");
  assert.equal(read(session("paid", { metadata: { kind: "auction_hold" } })), "waiting");
  assert.equal(read(session(undefined)), "waiting");
  assert.equal(read(session("something_new")), "waiting");
  assert.equal(read(session("paid", { id: undefined })), "waiting");
  assert.deepEqual(read(session("paid", { metadata: null })), { sale: "cs_test_1" });
});

test("a connected seller's renewals, refunds and chargebacks are lined up, and other notices count nothing", async () => {
  await send(seller(event("evt_renew1", "invoice.paid", { id: "in_1", amount_paid: 800 })));
  await send(seller(event("evt_refund", "charge.refunded", { id: "ch_1" })));
  await send(seller(event("evt_disput", "charge.dispute.created", { id: "dp_1" })));
  await send(event("evt_other1", "checkout.session.expired", session("unpaid")));
  assert.deepEqual(counted(), ["subscription_renewed", "refund", "chargeback"]);
});

test("a bill for nothing is not a renewal, and the first bill with money is", async () => {
  const bill = (id, over) => seller(event(id, "invoice.paid", { id: `in_${id}`, status: "paid", total: 800, amount_due: 0, amount_paid: 0, ...over }));
  const free = {
    evt_trial1: { total: 0, billing_reason: "subscription_create" },
    evt_discnt: { total: 0, subtotal: 800, billing_reason: "subscription_cycle" },
    evt_credit: { starting_balance: -800, billing_reason: "subscription_cycle" },
  };
  for (const [id, over] of Object.entries(free)) {
    assert.equal((await send(bill(id, over))).status, 200);
    assert.equal(globalThis.madeUp.db.notices.get(id).status, "processed");
  }
  assert.deepEqual(counted(), []);
  const afterTrial = bill("evt_month2", { amount_due: 800, amount_paid: 800, billing_reason: "subscription_cycle" });
  await send(afterTrial);
  await send(afterTrial);
  await send(bill("evt_partof", { starting_balance: -300, amount_due: 500, amount_paid: 500, billing_reason: "subscription_cycle" }));
  assert.deepEqual(counted(), ["subscription_renewed", "subscription_renewed"]);
});

test("only a paid bill with an amount above zero counts", () => {
  for (const amount_paid of [0, -1, null, undefined, "800"]) assert.equal(billPaidWithMoney(event("evt_x", "invoice.paid", { amount_paid })), false);
  assert.equal(billPaidWithMoney(event("evt_x", "invoice.payment_failed", { amount_paid: 800 })), false);
  assert.equal(billPaidWithMoney(event("evt_x", "invoice.paid", { amount_paid: 1 })), true);
});

test("what the first door tells is not told again here: plan bills, Learn, refunds and chargebacks on our own account", async () => {
  const learn = { kind: "learn_purchase", purchase_id: "7d9f0c3e-0000-4000-8000-000000000001" };
  await send(event("evt_plan01", "checkout.session.completed", session("paid", { mode: "subscription" })));
  await send(event("evt_plan02", "invoice.paid", { id: "in_1", amount_paid: 800 }));
  await send(event("evt_plan03", "charge.refunded", { id: "ch_1" }));
  await send(event("evt_plan04", "charge.dispute.created", { id: "dp_1" }));
  await send(event("evt_learn1", "checkout.session.completed", session("paid", { mode: "payment", metadata: learn })));
  assert.deepEqual(counted(), []);
  await send(event("evt_ticket", "checkout.session.completed", session("paid", { mode: "payment", metadata: { kind: "event_ticket" } })));
  assert.deepEqual(counted(), ["sale_paid"]);
});

test("a connected seller's subscription is counted by its bills, not by the checkout that starts it", async () => {
  await send(seller(event("evt_start1", "checkout.session.completed", session("paid", { mode: "subscription" }))));
  await send(seller(event("evt_bill01", "invoice.paid", { id: "in_1", amount_paid: 800 })));
  assert.deepEqual(counted(), ["subscription_renewed"]);
});

test("messages about the same money carry the same payment key, and other messages carry none", async () => {
  const { paymentKey, worthSendingAgain } = await import("../../supabase/functions/commission-events/keys.ts");
  const key = (kind, payload) => paymentKey({ kind, payload });
  assert.equal(key("sale_paid", { stripe_id: "in_1" }), "sale:in_1");
  assert.equal(key("subscription_renewed", { stripe_id: "in_1" }), "sale:in_1");
  assert.equal(key("sale_paid", { stripe_id: "sale:in_1" }), "sale:in_1");
  assert.equal(key("marketplace_order_settled", { order_id: "o1" }), key("sale_paid", { order_id: "o1" }));
  assert.equal(key("refund", { stripe_id: "re_1" }), "refund:re_1");
  assert.equal(key("chargeback", { stripe_id: "dp_1" }), "chargeback:dp_1");
  assert.equal(key("joined", { stripe_id: "x" }), null);
  assert.equal(key("sale_paid", null), null);
  assert.deepEqual([200, 400, 404, 408, 429, 500, 503].filter(worthSendingAgain), [408, 429, 500, 503]);
});
