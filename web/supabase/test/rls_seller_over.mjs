// Staff let a seller start over after Stripe closed their account: only then, only with a reason, always logged, and the money
// can only ever go to an account the seller, or a linked parent of a seller under 18, opens themselves. Made-up people and
// made-up Stripe answers. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_over.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { flag, member, nope, one, q, run, staff, told } from "./harness/market-helpers.mjs";
import { anotherParent, changed, CLEARED, cleared, clearedSeller, LINK, newId, on, rowFor, says, stripeClears, teenCleared, turns18, unlink } from "./harness/seller-helpers.mjs";
import { asMe, openSignUp, seeSeller, StripeError, stripeHas } from "./harness/stripe-doors.mjs";

const { startSellerOver } = await import("../../src/features/plans-billing/services/start-seller-over.ts");
const WHY = "They asked us, and Stripe's mail is with us";
const CLOSED = { charges_enabled: false, requirements: { disabled_reason: "rejected.other" } };
const over = (who, seller, why = WHY) => asMe(who, () => startSellerOver(seller, why));
const view = (who, seller) => run(who, "admin_seller_view", seller);
async function closes(id) { says(id, CLOSED); assert.equal((await changed(id)).status, 200); }
async function closedSeller() { const s = await clearedSeller(); await closes(s.id); return s; }
const logged = (uid) => q("select actor, reason, before from horsegpt.audit_log where action = 'pay.seller_start_over' and after ->> 'seller' = $1", [uid]);

await check("a closed seller can't sign up again until staff let them; then they open a new account, and only that one counts", async () => {
  const sent = await on(), { uid, id } = await closedSeller(), helper = await staff();
  assert.match(await openSignUp(uid), /problem=closed$/);
  assert.deepEqual([(await view(helper, uid)).state, (await view(helper, uid)).stuck], ["blocked", true]);
  const before = await told(uid, "seller_payments");
  assert.equal(await over(helper, uid), null);
  assert.equal(await told(uid, "seller_payments"), before + 1);
  const free = await rowFor(uid);
  assert.deepEqual([free.stripe_account_id, free.opened_by, free.stripe_state], [null, null, "none"]);
  assert.equal(await cleared(uid), false);
  assert.match(await openSignUp(uid, { again: true }), /problem=/, "an old link from Stripe opens nothing");
  sent.links.length = 0;
  assert.equal(await openSignUp(uid), LINK);
  const row = await rowFor(uid);
  assert.notEqual(row.stripe_account_id, id, "Stripe was asked for a new account, not the closed one again");
  assert.equal(row.opened_by, uid);
  assert.deepEqual(sent.links.map((l) => l.account), [row.stripe_account_id]);
  says(id, CLEARED);
  assert.equal((await changed(id)).status, 200);
  assert.equal(await cleared(uid), false, "the closed account never counts again, whatever Stripe says about it");
  assert.equal(await openSignUp(uid), LINK);
  assert.equal((await rowFor(uid)).stripe_account_id, row.stripe_account_id);
  await stripeClears(uid);
  assert.equal(await cleared(uid), true);
});

await check("who did it, when and why is kept, and staff see it", async () => {
  await on();
  const { uid, id } = await closedSeller(), helper = await staff();
  await over(helper, uid);
  const [line, ...more] = await logged(uid);
  assert.equal(more.length, 0);
  assert.deepEqual([line.actor, line.reason, line.before.stripe], [helper, WHY, id]);
  const seen = await view(helper, uid);
  assert.deepEqual([seen.starts.length, seen.starts[0].reason, seen.stuck], [1, WHY, false]);
  assert.ok(seen.starts[0].by);
  assert.ok(!JSON.stringify({ ...seen, row: null }).includes(id), "the account's id isn't shown");
});

await check("not without a reason, not by members, not for yourself or your own child", async () => {
  await on();
  const { uid } = await closedSeller(), helper = await staff();
  await nope(helper, /HG_REASON_REQUIRED/, "admin_seller_start_over", uid, "  no ");
  for (const who of [uid, await member()]) {
    await nope(who, /Only an admin/, "admin_seller_start_over", uid, WHY);
    await nope(who, /Only an admin/, "admin_seller_view", uid);
  }
  await nope("anon", /permission denied/, "admin_seller_start_over", uid, WHY);
  await nope(helper, /permission denied/, "seller_stuck", uid);
  await q("insert into horsegpt.admins (user_id) values ($1)", [uid]);
  await nope(uid, /HG_NOT_ALLOWED/, "admin_seller_start_over", uid, WHY);
  await nope(helper, /only the Owner/, "admin_seller_start_over", uid, WHY);
  const f = await teenCleared();
  await closes(f.id);
  await q("insert into horsegpt.admins (user_id) values ($1)", [f.parent]);
  await nope(f.parent, /HG_NOT_ALLOWED/, "admin_seller_start_over", f.teen, WHY);
  assert.equal((await logged(uid)).length + (await logged(f.teen)).length, 0);
});

await check("an account Stripe hasn't closed is never set aside, and Stripe is asked first", async () => {
  await on();
  const helper = await staff(), { uid, id } = await clearedSeller();
  assert.match(await over(helper, uid), /hasn't closed/);
  for (const about of [{ ...CLEARED, details_submitted: false, charges_enabled: false }, { ...CLEARED, charges_enabled: false }]) {
    says(id, about);
    await changed(id);
    await nope(helper, /HG_NOT_CLOSED/, "admin_seller_start_over", uid, WHY);
  }
  assert.equal((await rowFor(uid)).stripe_account_id, id);
  await nope(helper, /HG_NOT_CLOSED/, "admin_seller_start_over", await member(), WHY);
  // We last heard "closed", but Stripe has opened it again since.
  const back = await closedSeller();
  says(back.id, CLEARED);
  await q("update horsegpt.pay_accounts set stripe_asked_at = stripe_asked_at - interval '1 hour' where owner_id = $1", [back.uid]);
  assert.match(await over(helper, back.uid), /hasn't closed/);
  assert.deepEqual([(await rowFor(back.uid)).stripe_account_id, await cleared(back.uid)], [back.id, true]);
  const silent = await closedSeller();
  stripeHas(`/accounts/${silent.id}`, new StripeError("down", 500));
  assert.match(await over(helper, silent.uid), /didn't answer/);
  assert.equal((await rowFor(silent.uid)).stripe_account_id, silent.id);
});

await check("under 18: the first parent's closed account blocked everyone; after a start over a linked parent opens their own, a stranger or the teen can't", async () => {
  await on();
  const helper = await staff(), { parent, teen, id } = await teenCleared(), next = await anotherParent(teen);
  await closes(id);
  assert.match(await openSignUp(next, { child: teen }), /problem=closed$/);
  const heard = [await told(parent, "market_parent"), await told(next, "market_parent")];
  assert.equal(await over(helper, teen), null);
  assert.deepEqual([await told(parent, "market_parent"), await told(next, "market_parent")], heard.map((n) => n + 1), "both parents are told");
  assert.match(await openSignUp(teen), /problem=parent$/);
  assert.match(await openSignUp(await member(), { child: teen }), /problem=not_yours$/);
  assert.match(await openSignUp(helper, { child: teen }), /problem=not_yours$/);
  assert.equal(await openSignUp(next, { child: teen }), LINK);
  const row = await rowFor(teen);
  assert.notEqual(row.stripe_account_id, id);
  assert.equal(row.opened_by, next);
  await stripeClears(teen);
  assert.equal(await cleared(teen), true);
  await unlink(teen, next);
  assert.equal(await cleared(teen), false);
});

await check("a seller who turned 18 after the parent's account was closed opens their own once staff let them", async () => {
  await on();
  const helper = await staff(), { teen, id } = await teenCleared();
  await closes(id);
  await turns18(teen);
  assert.match(await openSignUp(teen), /problem=closed$/);
  assert.equal(await over(helper, teen), null);
  assert.equal(await openSignUp(teen), LINK);
  assert.deepEqual([(await rowFor(teen)).opened_by, (await seeSeller(teen)).view.again], [teen, false]);
});

await check("a parent whose set-aside account was closed can come back after a start over, with a new account", async () => {
  await on();
  const helper = await staff(), { parent, teen, id } = await teenCleared(), next = await anotherParent(teen);
  await unlink(teen, parent);
  await openSignUp(next, { child: teen });
  await closes(id);
  assert.equal((await view(helper, teen)).stuck, false, "the other parent's works, so nobody is stuck");
  await q("update horsegpt_lockbox.guardian_links set ended_at = null where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1)", [parent]);
  await unlink(teen, next);
  assert.match(await openSignUp(parent, { child: teen }), /problem=closed$/);
  const nextId = (await rowFor(teen)).stripe_account_id;
  assert.equal(await over(helper, teen), null);
  assert.equal((await rowFor(teen)).stripe_account_id, nextId, "the one in use stays where it was");
  assert.equal(await openSignUp(parent, { child: teen }), LINK);
  assert.ok(![id, nextId].includes((await rowFor(teen)).stripe_account_id));
});

await check("switched off, staff can't start anybody over; an account saved late is kept aside and never the closed one", async () => {
  await on();
  const helper = await staff(), { uid } = await closedSeller();
  await flag("seller_signup", false);
  await nope(helper, /HG_OFF/, "admin_seller_start_over", uid, WHY);
  await flag("seller_signup", true);
  assert.equal(await over(helper, uid), null);
  const { id: row } = await rowFor(uid), late = newId();
  await q("select horsegpt.svc_seller_save($1, $2, $3)", [row, late, uid]);
  assert.equal((await rowFor(uid)).stripe_account_id, null, "nothing is in use until the seller opens it themselves");
  assert.equal(await openSignUp(uid), LINK);
  assert.equal((await rowFor(uid)).stripe_account_id, late);
  assert.equal((await one("select jsonb_array_length(stripe_past) n from horsegpt.pay_accounts where id = $1", [row])).n, 1);
});
await finish();
