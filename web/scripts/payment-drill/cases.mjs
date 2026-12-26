import { randomUUID } from "node:crypto";

const HOUR = 3600;
const DAY = 24 * HOUR;
const FOREVER = 99;
const WAIT_LIMIT_MS = 25_000;

/** Who may knock, and what happens when Stripe itself goes quiet or our server dies halfway. */
export async function doorCases({ one, stripe, check, same, tag }) {
  const saved = async (id) => Number((await one(`select count(*) n from horsegpt_lockbox.stripe_events where event_id = $1`, [id])).n);
  const jobs = async (id) => Number((await one(`select count(*) n from horsegpt.lane4_outbox where payload ->> 'stripe_id' = $1`, [id])).n);

  await check("a forged notice is refused and leaves nothing behind", async () => {
    const e = stripe.keep(stripe.make(`evt_forged${tag}`, "invoice.paid", { id: "in_x" }));
    for (const door of ["plans", "connect"]) same((await stripe.send(e, { door, key: "whsec_wrong" })).status, 400, door);
    same(await saved(e.id), 0, "saved rows");
  });
  await check("a real notice sent again a day later by someone else is refused", async () => {
    const e = stripe.keep(stripe.make(`evt_old${tag}`, "invoice.paid", { id: "in_x" }));
    same((await stripe.send(e, { at: stripe.seconds() - DAY })).status, 400, "status");
  });
  await check("a signed notice Stripe itself doesn't know is not believed", async () => {
    const e = stripe.make(`evt_made${tag}`, "invoice.paid", { id: "in_x" });
    same([(await stripe.send(e)).status, await saved(e.id)], [500, 0], "status and saved rows");
  });
  await check("Stripe misses one question: we ask again and finish", async () => {
    const e = stripe.keep(stripe.make(`evt_slow${tag}`, "invoice.paid", { id: "in_slow" }));
    stripe.goSilent(1);
    same((await stripe.send(e, { door: "connect" })).status, 200, "status");
  });
  await check("Stripe stays silent: we give up in time, then finish when it is back", async () => {
    const e = stripe.keep(stripe.make(`evt_quiet${tag}`, "invoice.paid", { id: "in_quiet" }));
    stripe.goSilent(FOREVER);
    const first = await stripe.send(e, { door: "connect" });
    stripe.goSilent(0);
    same([first.status, first.ms < WAIT_LIMIT_MS], [500, true], "gave up");
    same([(await stripe.send(e, { door: "connect" })).status, await jobs(e.id)], [200, 1], "second try");
  });
  await check("our server died halfway: the next notice finishes the work, once", async () => {
    const e = stripe.keep(stripe.make(`evt_half${tag}`, "charge.refunded", { id: "ch_half" }));
    await one(`insert into horsegpt.webhook_events (provider, event_id, payload_hash, status) values ('stripe', $1, $1, 'received')`, [e.id]);
    same((await stripe.send(e, { door: "connect" })).result, "platform", "finished");
    same([(await stripe.send(e, { door: "connect" })).result, await jobs(e.id)], ["duplicate", 1], "repeat");
  });
}

/** A paid plan from the first payment through a failed renewal and back. */
export async function planCases({ one, stripe, check, same, member, tag }) {
  const now = stripe.seconds();
  const customer = `cus_${tag}`, sub = `sub_${tag}`;
  const plan = async () => (await one(`select plan_slug from horsegpt.billing_plan_of($1)`, [member])).plan_slug;
  const intent = (await one(`insert into horsegpt.checkout_intents (account_id, beneficiary_id, plan_slug, billing_interval, renewal_consent_at, renewal_terms_version, consent_text_hash)
    values ($1, $1, 'plus', 'month', now(), 'drill', repeat('a', 64)) returning id`, [member])).id;
  const subscription = (id, status, created, known = true) => stripe.keep(stripe.make(id, "customer.subscription.updated", {
    id: sub, customer, status, metadata: known ? { intent_id: intent } : {}, current_period_start: now, current_period_end: now + DAY,
    items: { data: [{ quantity: 1, price: { id: "price_drill", recurring: { interval: "month" } } }] },
  }, created));
  const bill = (id, type, invoice, cents = 2000) => stripe.keep(stripe.make(id, type, { id: invoice, customer, subscription: sub, amount_paid: cents, amount_due: cents, currency: "usd" }));

  await check("the bill arrives before we know the customer: Stripe is told to try again, and then it counts", async () => {
    const e = bill(`evt_early${tag}`, "invoice.paid", `in_early${tag}`);
    same((await stripe.send(e)).status, 500, "too early");
    same((await stripe.send(subscription(`evt_start${tag}`, "active", now))).result, "subscription_active", "plan starts");
    same([(await stripe.send(e)).result, await plan()], ["invoice_paid", "plus"], "second try");
  });
  await check("the same bill notice five times at once counts one sale", async () => {
    const e = bill(`evt_dup${tag}`, "invoice.paid", `in_dup${tag}`);
    const all = await Promise.all(Array.from({ length: 5 }, () => stripe.send(e)));
    same(all.filter((r) => r.result === "invoice_paid").length, 1, "applied once");
    same(Number((await one(`select count(*) n from horsegpt.sale_events where stripe_ref = $1`, [`in_dup${tag}`])).n), 1, "sales");
  });
  await check("an old notice that arrives late can't undo a newer one", async () => {
    same((await stripe.send(subscription(`evt_late${tag}`, "canceled", now - HOUR))).result, "stale", "answer");
    same(await plan(), "plus", "plan");
  });
  await check("a renewal fails: plan stays through the grace days, then Free, then back once paid", async () => {
    await stripe.send(bill(`evt_fail${tag}`, "invoice.payment_failed", `in_fail${tag}`));
    same((await stripe.send(subscription(`evt_due${tag}`, "past_due", now + 1))).result, "subscription_past_due", "past due");
    const days = Number((await one(`select extract(epoch from grace_until - now()) / 86400 d from horsegpt.subscriptions where stripe_subscription_id = $1`, [sub])).d);
    const setting = Number((await one(`select value #>> '{}' v from horsegpt.system_settings where key = 'grace_days'`)).v);
    same([Math.round(days), await plan()], [setting, "plus"], "grace days and plan");
    await one(`update horsegpt.subscriptions set grace_until = now() - interval '1 minute' where stripe_subscription_id = $1`, [sub]);
    same(await plan(), "free", "after the grace days");
    await stripe.send(bill(`evt_paid${tag}`, "invoice.paid", `in_fail${tag}`));
    await stripe.send(subscription(`evt_back${tag}`, "active", now + 2));
    same(await plan(), "plus", "after paying");
  });
  await check("a payment that belongs to nobody here is retried for an hour, then kept for staff", async () => {
    const e = stripe.keep(stripe.make(`evt_lost${tag}`, "invoice.paid", { id: "in_lost", customer: "cus_nobody" }, now - 2 * HOUR));
    same((await stripe.send(e)).status, 200, "status");
    same((await one(`select result from horsegpt_lockbox.stripe_events where event_id = $1`, [e.id])).result, "error", "kept as failed");
  });
}

/** A gift to a fundraiser counts even when the giver closes the page right after paying. */
export async function giftCases({ one, stripe, check, same, member, tag }) {
  const page = (await one(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Drill Farm', $2) returning id`, [member, `drill-${tag}`])).id;
  const fund = (await one(`insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents) values ($1, $2, 'Drill hay', 'Drill story', 100000) returning id`, [page, member])).id;
  const gift = async (cents) => {
    const session = `cs_test_${randomUUID().replace(/-/g, "")}`;
    const id = (await one(`insert into horsegpt.fundraiser_donations (fundraiser_id, donor_id, amount_cents, stripe_session, show_name) values ($1, $2, $3, $4, false) returning id`, [fund, member, cents, session])).id;
    return { id, session };
  };
  const paid = (g, cents, id, payment_status = "paid", type = "checkout.session.completed") => stripe.keep(stripe.make(id, type, { id: g.session, payment_status, amount_total: cents, metadata: { donation_id: g.id, fundraiser_id: fund } }));
  const status = async (id) => (await one(`select status from horsegpt.fundraiser_donations where id = $1`, [id])).status;

  await check("a paid gift counts once and the page owner is told once, however often Stripe says it", async () => {
    const g = await gift(2500);
    const e = paid(g, 2500, `evt_gift${tag}`);
    same([(await stripe.send(e)).result, (await stripe.send(e)).status, await status(g.id)], ["gift_paid", 200, "paid"], "gift");
    same(Number((await one(`select count(*) n from horsegpt.notifications where kind = 'donation' and user_id = $1 and link = $2`, [member, `/community/fundraisers/${fund}`])).n), 1, "notes");
  });
  await check("a wrong amount never counts, and staff see it", async () => {
    const g = await gift(9000);
    const e = paid(g, 100, `evt_short${tag}`);
    same([(await stripe.send(e)).status, await status(g.id)], [500, "pending"], "gift");
    same((await one(`select result from horsegpt_lockbox.stripe_events where event_id = $1`, [e.id])).result, "error", "kept as failed");
    same(Number((await one(`select count(*) n from horsegpt.admin_alerts where kind = 'webhook_failed' and period_key = $1`, [e.id])).n), 1, "alert");
  });
  await check("a gift paid by bank debit counts when the money clears, days later", async () => {
    const g = await gift(1200);
    same([(await stripe.send(paid(g, 1200, `evt_debit${tag}`, "unpaid"))).result, await status(g.id)], ["gift_unpaid", "pending"], "at checkout");
    same([(await stripe.send(paid(g, 1200, `evt_clear${tag}`, "paid", "checkout.session.async_payment_succeeded"))).result, await status(g.id)], ["gift_paid", "paid"], "when it clears");
  });
  await check("an unpaid checkout doesn't count as a gift", async () => {
    const g = await gift(700);
    same([(await stripe.send(paid(g, 700, `evt_unpaid${tag}`, "unpaid"))).result, await status(g.id)], ["gift_unpaid", "pending"], "gift");
  });
}
