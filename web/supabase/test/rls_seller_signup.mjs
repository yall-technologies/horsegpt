// Seller payment sign-up: who may start it, whose account is saved, who can read it, and when a seller counts as cleared.
// Made-up people and made-up Stripe answers. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_signup.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { evt } from "./harness/billing_admin-helpers.mjs";
import { birthDate, linkParent, member as signUp } from "./harness/profiles_social-helpers.mjs";
import { asOwner } from "./harness/rls-harness.mjs";
import { call, family, flag, lines, member, nope, no, one, product, q, run, service, shop, staff, told } from "./harness/market-helpers.mjs";
import { openSignUp, seeSeller, sellerNotice, StripeError, stripeHas } from "./harness/stripe-doors.mjs";

const LINK = "https://connect.stripe.test/setup/one";
let n = 0;
const newId = () => `acct_madeup${String((n += 1)).padStart(8, "0")}`;
const CLEARED = { charges_enabled: true, payouts_enabled: true, details_submitted: true, capabilities: { card_payments: "active", transfers: "active" }, requirements: { currently_due: [], past_due: [], disabled_reason: null } };
const rowFor = (uid) => one("select * from horsegpt.pay_accounts where owner_id = $1 and kind = 'seller'", [uid]);
const cleared = async (uid) => (await one("select horsegpt.seller_cleared($1) c", [uid])).c;

/** A made-up Stripe that opens accounts and links, and remembers what it was sent. The same key gives the same account back. */
function madeUpStripe() {
  const sent = { accounts: [], links: [] }, byKey = new Map();
  stripeHas("/accounts", (p, key) => {
    sent.accounts.push(p);
    if (!byKey.has(key)) { const id = newId(); byKey.set(key, id); says(id, { metadata: p.metadata }); }
    return { id: byKey.get(key) };
  });
  stripeHas("/account_links", (p) => { sent.links.push(p); return { url: LINK }; });
  return sent;
}
const notes = new Map();
/** What Stripe answers about an account from now on. The note on it stays, as at Stripe. */
function says(id, about) {
  if (about.metadata) notes.set(id, about.metadata);
  stripeHas(`/accounts/${id}`, { id, metadata: notes.get(id), ...about });
}
const changed = (id) => sellerNotice(evt("account.updated", { id }), id);
async function on() { await flag("seller_signup", true); return madeUpStripe(); }
/** A seller Stripe has cleared. */
async function clearedSeller() {
  const uid = await member();
  await openSignUp(uid);
  const { stripe_account_id: id } = await rowFor(uid);
  says(id, CLEARED);
  assert.equal((await changed(id)).status, 200);
  return { uid, id };
}

await check("switched off to begin with: nobody can start, nothing is asked of Stripe, and the page says it's off", async () => {
  const sent = madeUpStripe(), uid = await member();
  assert.match(await openSignUp(uid), /problem=off$/);
  await nope(uid, /HG_OFF/, "seller_signup_open", null, false);
  assert.equal((await seeSeller(uid)).view.on, false);
  assert.deepEqual([sent.accounts.length, await rowFor(uid)], [0, undefined]);
});

await check("a seller starts, comes back, and is cleared: one account, told once, saved by the server", async () => {
  const sent = await on(), uid = await member();
  assert.equal(await openSignUp(uid), LINK);
  assert.equal(await openSignUp(uid), LINK);
  const row = await rowFor(uid);
  assert.equal(sent.accounts.length, 1, "the second press uses the saved account");
  assert.deepEqual([sent.accounts[0].country, sent.accounts[0].metadata.pay_account], ["US", row.id]);
  assert.deepEqual(sent.links.map((l) => [l.account, l.type, l.return_url, l.refresh_url]), Array(2).fill([row.stripe_account_id, "account_onboarding", "http://localhost/pay/seller?back=1", "http://localhost/pay/seller/open"]));
  assert.equal(await cleared(uid), false);
  says(row.stripe_account_id, { ...CLEARED, charges_enabled: false, requirements: { currently_due: ["external_account"], current_deadline: 1893456000 } });
  const half = (await seeSeller(uid)).view;
  assert.deepEqual([half.state, half.needs, half.cleared], ["needs", ["external_account"], false]);
  says(row.stripe_account_id, CLEARED);
  assert.equal((await changed(row.stripe_account_id)).status, 200);
  assert.equal((await changed(row.stripe_account_id)).status, 200);
  assert.deepEqual([(await rowFor(uid)).stripe_state, await cleared(uid)], ["ready", true]);
  assert.equal((await one("select count(*)::int n from horsegpt.notifications where user_id = $1 and title = 'You can be paid by card now'", [uid])).n, 1);
});

await check("two first presses at the same moment save one account, and the late one gets the saved one", async () => {
  await on();
  const uid = await member();
  const row = await run(uid, "seller_signup_open", null, false), a = newId(), b = newId();
  assert.equal(await service("svc_seller_save", row, a), a);
  assert.equal(await service("svc_seller_save", row, b), a);
});

await check("nobody can attach an account, take somebody else's, or change a saved one", async () => {
  await on();
  const { uid, id } = await clearedSeller(), other = await member();
  const row = (await rowFor(uid)).id;
  for (const who of [uid, other, "anon"]) {
    await nope(who, /permission denied/, "svc_seller_save", row, newId());
    await nope(who, /permission denied/, "svc_seller_account", row);
    await nope(who, /permission denied/, "svc_seller_status", id, row, "ready", [], null, new Date().toISOString(), null);
    await nope(who, /permission denied/, "seller_cleared", uid);
    await no(who, /permission denied/, "update horsegpt.pay_accounts set stripe_state = 'ready'");
    await no(who, /permission denied/, "insert into horsegpt.pay_accounts (owner_id, kind, stripe_account_id) values ($1, 'seller', $2)", [other, id]);
  }
  const theirs = await run(other, "seller_signup_open", null, false);
  await assert.rejects(service("svc_seller_save", theirs, id), /pay_accounts_stripe_once/);
});

await check("a saved account can't be swapped, even by the owner of the database", async () => {
  await on();
  const { uid } = await clearedSeller();
  await assert.rejects(q("update horsegpt.pay_accounts set stripe_account_id = null where owner_id = $1", [uid]), /HG_ACCOUNT_KEPT/);
});

await check("a seller reads only their own", async () => {
  await on();
  const { uid } = await clearedSeller(), other = await member();
  assert.equal((await call(other, "select * from horsegpt.pay_accounts")).length, 0);
  await nope(other, /HG_NOT_PARENT/, "seller_signup_view", uid);
  await nope(other, /HG_NOT_PARENT/, "seller_signup_open", uid, false);
  assert.equal((await seeSeller(other, uid)).refused, true);
  await nope("anon", /permission denied/, "seller_signup_view", null);
  assert.equal(JSON.stringify(await run(uid, "seller_signup_view", null)).includes("acct_"), false, "the page is never sent the account's name");
});

await check("Stripe closes an account: card sales stop, the seller is told, and coming back for a link doesn't go round in circles", async () => {
  await on();
  const { uid, id } = await clearedSeller();
  says(id, { ...CLEARED, charges_enabled: false, requirements: { disabled_reason: "rejected.fraud" } });
  assert.match(await openSignUp(uid, { again: true }), /problem=closed$/);
  assert.deepEqual([(await rowFor(uid)).stripe_state, await cleared(uid)], ["blocked", false]);
  assert.match(await openSignUp(uid), /problem=closed$/);
  assert.equal(JSON.stringify((await seeSeller(uid)).view).includes("fraud"), false, "why is for staff, not the page");
  assert.equal((await one("select after ->> 'stripe_reason' r from horsegpt.audit_log where action = 'pay.seller_state' and after ->> 'state' = 'blocked' order by at desc limit 1")).r, "rejected.fraud");
});

await check("an account that isn't connected to us any more is closed, and its last notice is settled", async () => {
  await on();
  const { uid, id } = await clearedSeller();
  stripeHas(`/accounts/${id}`, new StripeError("no access", 403, "account_invalid"));
  assert.equal((await sellerNotice(evt("account.application.deauthorized", { id: "ca_1" }), id)).status, 200);
  assert.equal(await cleared(uid), false);
});

await check("Stripe not answering changes nothing, and the page says it may be old", async () => {
  await on();
  const { uid, id } = await clearedSeller();
  await q("update horsegpt.pay_accounts set stripe_asked_at = now() - interval '1 hour' where owner_id = $1", [uid]);
  for (const down of [new StripeError("down", 500), new StripeError("bad key", 401, "api_key_expired")]) {
    stripeHas(`/accounts/${id}`, down);
    assert.equal((await seeSeller(uid)).old, true);
    assert.equal((await changed(id)).status, 500, "Stripe sends it again");
    assert.equal(await cleared(uid), true);
  }
});

await check("an older answer never replaces a newer one", async () => {
  await on();
  const { uid, id } = await clearedSeller();
  assert.equal(await service("svc_seller_status", id, null, "blocked", [], null, "2020-01-01T00:00:00Z", null), "ready");
  assert.equal(await cleared(uid), true);
});

await check("a lost first save heals itself from Stripe's notice; a stranger's account doesn't get in", async () => {
  await on();
  const uid = await member(), id = newId(), stranger = newId(), boss = await staff();
  const row = await run(uid, "seller_signup_open", null, false);
  says(id, { ...CLEARED, metadata: { app: "horsegpt", pay_account: row } });
  assert.equal((await changed(id)).status, 200);
  assert.deepEqual([(await rowFor(uid)).stripe_account_id, await told(boss, "staff_alert")], [id, 0]);
  says(stranger, { ...CLEARED, metadata: { app: "another", pay_account: row } });
  assert.equal((await changed(stranger)).status, 500);
  assert.equal(await told(boss, "staff_alert"), 1);
});

await check("under 18: the child asks, only the linked parent does the sign-up, and unlinking closes card sales", async () => {
  await on();
  const { parent, teen } = await family(), stranger = await member();
  assert.match(await openSignUp(teen), /problem=parent$/);
  await run(teen, "seller_signup_ask");
  assert.equal(await told(parent, "market_parent"), 1);
  await nope(teen, /HG_TOO_SOON: 24 hours/, "seller_signup_ask");
  assert.match(await openSignUp(stranger, { child: teen }), /problem=not_yours$/);
  assert.match(await openSignUp(parent, { child: teen, again: true }), /problem=failed$/, "a link alone is not a yes");
  assert.equal((await rowFor(teen)).parent_ok_by, null);
  assert.equal(await openSignUp(parent, { child: teen }), LINK);
  const row = await rowFor(teen);
  assert.deepEqual([row.parent_ok_by, await rowFor(parent)], [parent, undefined]);
  says(row.stripe_account_id, CLEARED);
  assert.equal((await changed(row.stripe_account_id)).status, 200);
  assert.equal(await cleared(teen), true);
  assert.equal((await seeSeller(parent, teen)).view.cleared, true);
  await flag("market_minors", false);
  assert.equal(await cleared(teen), false);
  await flag("market_minors", true);
  await q("update horsegpt_lockbox.guardian_links set ended_at = now() where minor_link = (select link_id from horsegpt_lockbox.links where user_id = $1)", [teen]);
  assert.equal(await cleared(teen), false);
});

await check("under 13, or no parent linked: refused", async () => {
  await on();
  const parent = await member();
  await asOwner();
  const kid = await signUp({ is_18_plus: false, birth_date: birthDate(15) }), alone = await signUp({ is_18_plus: false, birth_date: birthDate(15) });
  await linkParent(parent, kid);
  await q("set local session_replication_role = replica"); // sign-up refuses under 13, so the test sets the age directly
  await q("update horsegpt.accounts set adult_on = $2::date + interval '18 years', age_group = null where user_id = $1", [kid, birthDate(11)]);
  await q("set local session_replication_role = origin");
  await nope(kid, /HG_ADULTS_ONLY/, "seller_signup_ask");
  assert.match(await openSignUp(parent, { child: kid }), /problem=(adults|not_yours)$/);
  await nope(alone, /HG_NEEDS_PARENT/, "seller_signup_ask");
});

await check("opening needs a signed-in member and is limited to the number Admin set", async () => {
  await on();
  assert.equal(await openSignUp(null), "http://localhost/sign-in?next=/pay/seller", "signed out");
  const uid = await member();
  await q("update horsegpt.system_settings set value = '2' where key = 'seller_opens_per_day'");
  assert.deepEqual([await openSignUp(uid), await openSignUp(uid)], [LINK, LINK]);
  assert.match(await openSignUp(uid), /problem=limit$/);
});

await check("a card order needs a cleared seller; paying the shop directly always works", async () => {
  await on();
  await flag("market_card_pay", true);
  const { uid, id } = await clearedSeller(), plain = await member(), buyer = await member();
  for (const [owner, takes] of [[uid, true], [plain, false]]) {
    const s = await shop(owner), { size } = await product(owner, s);
    const order = (card) => ["shop_order_place", s, lines([size, 1]), { card, seen_cents: "2500" }];
    assert.equal(await run(buyer, "shop_takes_cards", s), takes);
    if (takes) assert.ok(await run(buyer, ...order(true)));
    else await nope(buyer, /HG_NO_CARDS/, ...order(true));
    assert.ok(await run(buyer, ...order(false)));
  }
  await flag("market_card_pay", false);
  const s = (await one("select id from horsegpt.shops where owner_id = $1", [uid])).id;
  assert.equal(await run(buyer, "shop_takes_cards", s), false);
  await flag("market_card_pay", true);
  says(id, { ...CLEARED, payouts_enabled: false });
  await changed(id);
  assert.equal(await run(buyer, "shop_takes_cards", s), false);
});

await check("a child's card order: the parent can't say yes once the shop isn't cleared", async () => {
  await on();
  await flag("market_card_pay", true);
  const { uid, id } = await clearedSeller(), { parent, teen } = await family();
  const s = await shop(uid), { size } = await product(uid, s);
  const order = await run(teen, "shop_order_place", s, lines([size, 1]), { card: true, seen_cents: "2500" });
  says(id, { ...CLEARED, charges_enabled: false });
  await changed(id);
  await nope(parent, /HG_NO_CARDS/, "shop_order_parent", order, true);
  await run(parent, "shop_order_parent", order, false);
});

await check("barn bills: as before while sign-up is off, only a cleared barn while it's on", async () => {
  const { uid } = await (async () => { await on(); return clearedSeller(); })(), plain = await member(), buyer = await member();
  const page = async (owner) => (await one("insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm', $1, 'Sample Barn', $2) returning id", [`sample-${owner}`, owner])).id;
  const good = await page(uid), bad = await page(plain);
  assert.deepEqual([await run(buyer, "bill_takes_cards", good), await run(buyer, "bill_takes_cards", bad)], [true, false]);
  await flag("seller_signup", false);
  assert.equal(await run(buyer, "bill_takes_cards", bad), true);
});

await check("a closed account is never cleared", async () => {
  await on();
  const { uid } = await clearedSeller();
  await q("select set_config('horsegpt.allow_status_change', 'on', true)");
  await q("update horsegpt.accounts set status = 'closed' where user_id = $1", [uid]);
  assert.equal(await cleared(uid), false);
});
await finish();
