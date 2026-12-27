// Whose Stripe account it is: the account belongs to whoever opened it, so it stops counting when that person can't be paid for
// the seller any more. Parents who come and go, and a seller who turns 18. Made-up people and made-up Stripe answers.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_holder.mjs
import assert from "node:assert/strict";
import { asOwner, check, finish } from "./harness/rls-harness.mjs";
import { linkParent } from "./harness/profiles_social-helpers.mjs";
import { family, member, no, one, run, service, staff, told } from "./harness/market-helpers.mjs";
import { LINK, newId, CLEARED, rowFor, cleared, says, changed, on, refusedForAll, unlink, anotherParent, stripeClears, teenCleared, turns18 } from "./harness/seller-helpers.mjs";
import { openSignUp, seeSeller } from "./harness/stripe-doors.mjs";

await check("a new parent never gets the first parent's account: theirs is a new one, closed until Stripe clears it", async () => {
  const sent = await on(), { parent, teen, id } = await teenCleared(), next = await anotherParent(teen);
  await unlink(teen, parent);
  const page = (await seeSeller(next, teen)).view;
  assert.deepEqual([page.again, page.state, page.needs, page.cleared], [true, "none", [], false], "the page offers a fresh start");
  sent.links.length = 0;
  assert.match(await openSignUp(next, { child: teen, again: true }), /problem=other$/, "a link alone doesn't take over");
  assert.equal(await openSignUp(next, { child: teen }), LINK);
  const row = await rowFor(teen);
  assert.notEqual(row.stripe_account_id, id);
  assert.deepEqual(sent.links.map((l) => l.account), [row.stripe_account_id], "no link to the first parent's account was ever made");
  assert.deepEqual([row.opened_by, row.stripe_past.map((p) => [p.id, p.by]), await cleared(teen)], [next, [[id, parent]], false]);
  await stripeClears(teen);
  assert.equal(await cleared(teen), true);
});

await check("while the first parent is linked, another one can't take over a finished sign-up, and unlinking still closes it", async () => {
  const sent = await on(), { parent, teen, id } = await teenCleared(), next = await anotherParent(teen);
  says(id, { ...CLEARED, requirements: { currently_due: ["individual.ssn_last_4"] } });
  await changed(id);
  const page = (await seeSeller(next, teen)).view;
  assert.deepEqual([page.other, page.needs, page.cleared], [true, [], true], "what Stripe asks the first parent is theirs alone");
  sent.links.length = 0;
  assert.match(await openSignUp(next, { child: teen }), /problem=other$/);
  assert.deepEqual([sent.links.length, (await rowFor(teen)).opened_by, await cleared(teen)], [0, parent, true]);
  await unlink(teen, parent);
  assert.equal(await cleared(teen), false);
});

await check("a sign-up the first parent never finished can be started afresh by the other", async () => {
  await on();
  const { parent, teen } = await family(), next = await anotherParent(teen);
  await openSignUp(parent, { child: teen });
  const { stripe_account_id: id } = await rowFor(teen);
  assert.equal(await openSignUp(next, { child: teen }), LINK);
  assert.notEqual((await rowFor(teen)).stripe_account_id, id);
  assert.match(await openSignUp(parent, { child: teen, again: true }), /problem=other$/);
});

await check("turning 18: the parent's account stops counting, linked or not, and the seller opens their own", async () => {
  const sent = await on(), { parent, teen, id } = await teenCleared();
  await turns18(teen);
  assert.equal(await cleared(teen), false, "the parent is still linked, but it is the parent's bank");
  assert.equal((await seeSeller(parent, teen)).refused, true, "an adult's sign-up isn't a parent's to see");
  assert.match(await openSignUp(parent, { child: teen }), /problem=not_yours$/);
  await unlink(teen, parent);
  assert.equal(await cleared(teen), false);
  assert.equal((await seeSeller(teen)).view.again, true);
  sent.links.length = 0;
  assert.equal(await openSignUp(teen), LINK);
  const row = await rowFor(teen);
  assert.deepEqual([row.opened_by, row.stripe_account_id !== id, sent.links.map((l) => l.account)], [teen, true, [row.stripe_account_id]]);
  assert.equal(await cleared(teen), false);
  await stripeClears(teen);
  assert.equal(await cleared(teen), true);
});

await check("notices for an account that was set aside are known, alert nobody, and never clear the seller", async () => {
  await on();
  const { parent, teen, id } = await teenCleared(), next = await anotherParent(teen), boss = await staff();
  await unlink(teen, parent);
  await openSignUp(next, { child: teen });
  assert.equal((await changed(id)).status, 200);
  assert.deepEqual([await cleared(teen), (await rowFor(teen)).stripe_state, await told(boss, "staff_alert")], [false, "started", 0]);
  await stripeClears(teen);
  says(id, { ...CLEARED, requirements: { disabled_reason: "rejected.other" } });
  assert.equal((await changed(id)).status, 200);
  assert.deepEqual([await cleared(teen), (await rowFor(teen)).stripe_past[0].state], [true, "blocked"], "nor do they close the new one");
  await refusedForAll(/HG_ACCOUNT_KEPT/, "update horsegpt.pay_accounts set stripe_past = '[]' where owner_id = $1", [teen]);
  await assert.rejects(service("svc_seller_save", await run(await member(), "seller_signup_open", null, false), id, next), /HG_ACCOUNT_TAKEN/);
});

await check("the first parent linked again: the same account counts again if nobody else took over", async () => {
  await on();
  const { parent, teen, id } = await teenCleared();
  await unlink(teen, parent);
  assert.equal(await cleared(teen), false);
  await linkParent(parent, teen);
  assert.deepEqual([await cleared(teen), (await rowFor(teen)).stripe_account_id], [true, id]);
});

await check("the first parent linked again after a second one took over gets their own account back, once Stripe is asked again", async () => {
  const sent = await on(), { parent, teen, id } = await teenCleared(), next = await anotherParent(teen);
  await unlink(teen, parent);
  await openSignUp(next, { child: teen });
  const second = await stripeClears(teen);
  await asOwner();
  await linkParent(parent, teen);
  assert.match(await openSignUp(parent, { child: teen }), /problem=other$/, "the second parent has it while linked");
  await unlink(teen, next);
  const made = sent.accounts.length;
  assert.equal(await openSignUp(parent, { child: teen }), LINK);
  const row = await rowFor(teen);
  assert.deepEqual([row.stripe_account_id, row.stripe_past.map((p) => p.id), sent.accounts.length], [id, [second], made]);
  assert.equal(await cleared(teen), false);
  await stripeClears(teen);
  assert.equal(await cleared(teen), true);
});

await check("an account Stripe closed after it was set aside doesn't come back", async () => {
  await on();
  const { parent, teen, id } = await teenCleared(), next = await anotherParent(teen);
  await unlink(teen, parent);
  await openSignUp(next, { child: teen });
  says(id, { ...CLEARED, requirements: { disabled_reason: "rejected.fraud" } });
  await changed(id);
  await unlink(teen, next);
  await asOwner();
  await linkParent(parent, teen);
  assert.match(await openSignUp(parent, { child: teen }), /problem=closed$/);
});

await check("two parents at the same moment: a late answer from Stripe is never saved for the wrong one", async () => {
  await on();
  const { parent, teen } = await family(), next = await anotherParent(teen), late = newId(), mine = newId();
  const row = await run(parent, "seller_signup_open", teen, false);
  await run(next, "seller_signup_open", teen, false);
  assert.equal(await service("svc_seller_save", row, late, parent), null);
  assert.equal(await service("svc_seller_save", row, mine, next), mine);
  assert.deepEqual([await service("svc_seller_account", row, parent), await service("svc_seller_account", row, next)], [null, mine]);
  says(late, { ...CLEARED, metadata: { app: "horsegpt", pay_account: row, opened_by: parent } });
  assert.equal((await changed(late)).status, 200);
  assert.deepEqual([(await rowFor(teen)).stripe_account_id, await cleared(teen)], [mine, false]);
});
await check("nobody is told about an account that doesn't count for the seller any more", async () => {
  await on();
  const { parent, teen } = await family();
  await openSignUp(parent, { child: teen });
  const { stripe_account_id: id } = await rowFor(teen);
  await unlink(teen, parent);
  const before = await told(teen, "seller_payments");
  says(id, CLEARED);
  await changed(id);
  says(id, { ...CLEARED, charges_enabled: false, requirements: { currently_due: ["external_account"] } });
  await changed(id);
  assert.equal(await told(teen, "seller_payments"), before);
});
await finish();
