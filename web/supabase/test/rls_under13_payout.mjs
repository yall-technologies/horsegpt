// What a child under 13 earns is owed to their linked parent (migration 20261224097000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_under13_payout.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";

const TEEN = 15;
const CHILD = 11;
const minor = () => member({ is_18_plus: false, birth_date: birthDate(TEEN) });
async function setAge(id, years) {
  await asOwner();
  await db.query("set local session_replication_role = replica"); // sign-up refuses under 13, so the test sets the age directly
  await db.query(`update horsegpt.accounts set adult_on = $2::date + interval '18 years', age_group = $3 where user_id = $1`,
    [id, birthDate(years), years < 13 ? null : "13_17"]);
  await db.query("set local session_replication_role = origin");
}
async function child() { const id = await minor(); await setAge(id, CHILD); return id; }
async function share(earner) {
  await asOwner();
  return one(`insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until, status)
    values (gen_random_uuid(), $1, 1, 4000, 500, now() - interval '1 day', 'held') returning id, payee_id`, [earner]);
}
const shareNow = (id) => one(`select payee_id, status from horsegpt.affiliate_ledger where id = $1`, [id]);
async function release(owner) {
  await asOwner();
  const payout = randomUUID();
  await db.query(`insert into horsegpt.affiliate_gate2 (owner_id, agreement_version, agreement_signed_at, lockbox_tax, kyc_kyb, ofac_clear, admin_qualified, hold_until, stage)
    values ($1, 'v1', now(), true, true, true, true, now() - interval '1 day', 'held') on conflict do nothing`, [owner]);
  await db.query(`insert into horsegpt.payout_screens (payout_id, owner_id, ofac_status) values ($1, $2, 'clear')`, [payout, owner]);
  await db.query(`update horsegpt.commerce_rules set value_int = 0 where rule_key = 'payout_dual_key_count'`); // two signatures aren't what's tested here
  return (await one(`select horsegpt.lane4_release_payout($1, $2) r`, [owner, payout])).r;
}

await check("an adult and a teen are owed what they earn; an under-13's goes to their approved parent, or waits", async () => {
  await asOwner();
  const [adult, teen, kid, alone, parent] = [await member(), await minor(), await child(), await child(), await member()];
  await linkParent(parent, teen);
  await linkParent(parent, kid);
  assert((await share(adult)).payee_id === adult, "adult");
  assert((await share(teen)).payee_id === teen, "a teen is paid directly");
  assert((await share(kid)).payee_id === parent, "under 13 didn't go to the parent");
  assert((await share(alone)).payee_id === null, "under 13 with no parent was given to someone");
});

await check("releasing a payout: the child gets nothing, the parent gets it, and a late parent link counts", async () => {
  await asOwner();
  const [kid, parent] = [await child(), await member()];
  const s = await share(kid);
  assert(await release(kid) === "released", "setup: the release didn't run");
  assert((await shareNow(s.id)).status === "held", "the child was paid");
  await linkParent(parent, kid);
  assert(await release(parent) === "released", "the parent couldn't release");
  const after = await shareNow(s.id);
  assert(after.status === "payable" && after.payee_id === parent, JSON.stringify(after));
});

await check("an ended or unapproved parent link is not paid; a child who turns 13 is paid directly", async () => {
  await asOwner();
  const [kid, parent] = [await child(), await member()];
  await linkParent(parent, kid);
  const s = await share(kid);
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
  await release(parent);
  assert((await shareNow(s.id)).status === "held", "a parent whose link ended was paid");
  await setAge(kid, TEEN);
  await release(kid);
  const after = await shareNow(s.id);
  assert(after.status === "payable" && after.payee_id === kid, `at 13: ${JSON.stringify(after)}`);
});

await check("Learn earnings name the parent too, and can't be marked paid while no parent is linked", async () => {
  await asOwner();
  const [kid, parent, buyer] = [await child(), await member(), await member()];
  await db.query("set local session_replication_role = replica"); // no course or purchase is needed to test who is owed
  await db.query("alter table horsegpt.creator_earnings enable always trigger creator_earnings_payee"); // rolled back with the test
  await db.query(`select horsegpt.learn_add_earning($1, 'sale', 'course', gen_random_uuid(), null, $2, 'Course', 1000, $3, false)`, [kid, buyer, `u13-${kid}`]);
  await db.query("set local session_replication_role = origin");
  const e = await one(`select id, payee_id, payout_route from horsegpt.creator_earnings where creator_id = $1`, [kid]);
  assert(e.payout_route === "parent" && e.payee_id === null, JSON.stringify(e));
  await db.query(`update horsegpt.creator_earnings set available_on = current_date where id = $1`, [e.id]);
  const mark = async () => (await one(`select horsegpt.svc_learn_mark_paid_out(array[$1::uuid], 'po_1') n`, [e.id])).n;
  assert(await mark() === 0, "marked paid with nobody to pay");
  await linkParent(parent, kid);
  assert(await mark() === 1, "couldn't be paid to the parent");
  await as("authenticated", parent);
  assert((await one(`select payee_id from horsegpt.creator_earnings where id = $1`, [e.id]))?.payee_id === parent, "the parent can't see it");
  await as("authenticated", buyer);
  assert(!(await one(`select id from horsegpt.creator_earnings where id = $1`, [e.id])), "someone else can see it");
});

await finish();
