// What a child under 13 earns is owed to their linked parent (migration 20261224122000).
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
  await db.query("alter table horsegpt.creator_earnings drop constraint creator_earnings_purchase_id_fkey"); // no course is needed here; undone with the test
  await db.query(`select horsegpt.learn_add_earning($1, 'sale', 'course', gen_random_uuid(), null, $2, 'Course', 1000, $3, false)`, [kid, buyer, `u13-${kid}`]);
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

const endLink = (parent) => db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()
  where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1)`, [parent]);

await check("when a parent link ends, the former parent stops seeing the child's earnings and the next parent is owed them", async () => {
  await asOwner();
  const [kid, first, next, buyer] = [await child(), await member(), await member(), await member()];
  await linkParent(first, kid);
  const s = await share(kid);
  await db.query("alter table horsegpt.creator_earnings drop constraint creator_earnings_purchase_id_fkey");
  await db.query(`select horsegpt.learn_add_earning($1, 'sale', 'course', gen_random_uuid(), null, $2, 'Course', 1000, $3, false)`, [kid, buyer, `u13b-${kid}`]);
  const sees = async (who) => {
    await as("authenticated", who);
    const r = await one(`select (select count(*)::int from horsegpt.affiliate_ledger where recipient_id = $1) + (select count(*)::int from horsegpt.creator_earnings where creator_id = $1) n`, [kid]);
    await asOwner();
    return r.n;
  };
  assert(await sees(first) === 2, "setup: the linked parent can't see them");
  await endLink(first);
  assert(await sees(first) === 0, "the former parent still sees them");
  assert((await shareNow(s.id)).payee_id === null, "the money didn't wait");
  await linkParent(next, kid);
  assert(await sees(next) === 2, "the new parent can't see them");
  assert(await release(next) === "released", "the new parent couldn't release");
  const after = await shareNow(s.id);
  assert(after.status === "payable" && after.payee_id === next, JSON.stringify(after));
});

await check("a share cleared for a parent whose link then ends goes back to held; one already paid stays theirs", async () => {
  await asOwner();
  const [kid, parent] = [await child(), await member()];
  await linkParent(parent, kid);
  const [open, paid] = [await share(kid), await share(kid)];
  assert(await release(parent) === "released", "setup: the release didn't run");
  await db.query(`update horsegpt.affiliate_ledger set status = 'paid' where id = $1`, [paid.id]);
  await endLink(parent);
  const [a, b] = [await shareNow(open.id), await shareNow(paid.id)];
  assert(a.status === "held" && a.payee_id === null, JSON.stringify(a));
  assert(b.status === "paid" && b.payee_id === parent, JSON.stringify(b));
});

await check("a second parent is owed the money once the first one's account is closed", async () => {
  await asOwner();
  const [kid, first, second] = [await child(), await member(), await member()];
  await linkParent(first, kid);
  await linkParent(second, kid);
  const s = await share(kid);
  await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.accounts set status = 'closed' where user_id = $1`, [first]);
  await db.query("set local session_replication_role = origin");
  assert(await release(second) === "released", "the second parent couldn't release");
  const after = await shareNow(s.id);
  assert(after.status === "payable" && after.payee_id === second, JSON.stringify(after));
});

await check("Admin can raise the age a parent is paid for; under 13 always goes to the parent", async () => {
  await asOwner();
  const [adult, teen, kid, parent] = [await member(), await minor(), await child(), await member()];
  await linkParent(parent, teen);
  await linkParent(parent, kid);
  const under = async (n) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $1::jsonb where key = 'parent_paid_under_age'`, [String(n)]); };
  for (const [age, who] of [[TEEN, teen], [TEEN + 1, parent], [18, parent], [13, teen]]) {
    await under(age);
    assert((await share(teen)).payee_id === who, `a ${TEEN}-year-old with the age at ${age}`);
    assert((await share(kid)).payee_id === parent, `under 13 with the age at ${age}`);
    assert((await share(adult)).payee_id === adult, `an adult with the age at ${age}`);
    await as("authenticated", teen);
    assert((await one(`select payout_route r from horsegpt.learn_my_earnings_summary()`)).r === (who === teen ? "member" : "parent"), `the page at ${age}`);
  }
});

await finish();
