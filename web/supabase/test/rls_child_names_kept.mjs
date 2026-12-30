// A child rider's name after a parent takes them off, and what Accounts, Plans, Invites and the cards add to "download my data" (migration 20261226212800).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_child_names_kept.mjs
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { admin, assert, birthDate, linkParent, member, one } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const download = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() x`)).x; };
const has = (x, word) => JSON.stringify(x).includes(word);
// A 14-year-old rider whose page is already gone, with an invite to their own account waiting.
async function childWithInvite(parent) {
  await as("authenticated", parent);
  const { child_id } = await one(`select * from horsegpt.guardian_add_child('Samplefirst', 'Samplelast', $1::date, 'v1')`, [birthDate(14)]);
  const invite = await one(`select * from horsegpt.guardian_release_child($1, 'own.account@example.test')`, [child_id]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.child_riders set profile_id = null where id = $1`, [child_id]);
  return { child_id, invite };
}

await check("a child taken off keeps their name in the lockbox, and only their parent's own download still has it", async () => {
  await asOwner();
  const [parent, other, staff] = [await member(), await member(), await admin()];
  const { child_id } = await childWithInvite(parent);
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_remove_child($1)`, [child_id]);
  await asOwner();
  const kept = await one(`select first_name, last_name from horsegpt_lockbox.child_riders where id = $1`, [child_id]);
  assert(kept.first_name === "Samplefirst" && kept.last_name === "Samplelast", JSON.stringify(kept));
  for (const who of [parent, other, staff]) {
    await as("authenticated", who);
    await mustFail(`select first_name from horsegpt_lockbox.child_riders`, [], /permission denied/);
    assert((await rows(`select * from horsegpt.my_children()`)).length === 0, "still on a list");
  }
  await as("anon", null);
  await mustFail(`select first_name from horsegpt_lockbox.child_riders`, [], /permission denied/);
  const mine = await download(parent);
  assert(mine.children.length === 0 && mine.children_taken_off[0].first_name === "Samplefirst", "the parent's download is wrong");
  assert(mine.child_agreements.length > 0 && mine.child_agreements.every((c) => c.withdrawn_at), "an agreement still stands");
  for (const who of [other, staff]) assert(!has(await download(who), "Samplefirst"), "somebody else's download has the child's name");
});
await check("once a child is taken off, their record is closed, their waiting invite stops, and no reminder is sent about them", async () => {
  await asOwner();
  const parent = await member();
  const { child_id, invite } = await childWithInvite(parent);
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_remove_child($1)`, [child_id]);
  for (const sql of [`select horsegpt.guardian_remove_child($1)`, `select horsegpt.guardian_update_child($1, 'New')`, `select horsegpt.guardian_update_child($1, null, null, true, 'v1')`,
    `select horsegpt.guardian_set_child_ai_training($1, true)`, `select * from horsegpt.guardian_release_child($1, 'again@example.test')`]) await mustFail(sql, [child_id], /Not your child rider/);
  await asOwner();
  const i = await one(`select revoked_at from horsegpt.invite_links where id = $1`, [invite.id]);
  const c = await one(`select release_invite_id, adult_notice_at, first_name from horsegpt_lockbox.child_riders where id = $1`, [child_id]);
  assert(i.revoked_at && c.release_invite_id === null && c.adult_notice_at && c.first_name === "Samplefirst", JSON.stringify([i, c]));
});
await check("a child who is still on the list can be changed as before", async () => {
  await asOwner();
  const parent = await member();
  const { child_id } = await childWithInvite(parent);
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_update_child($1, 'Samplenew')`, [child_id]);
  await db.query(`select horsegpt.guardian_set_child_ai_training($1, true)`, [child_id]);
  assert((await one(`select first_name from horsegpt.my_children()`)).first_name === "Samplenew", "the name didn't change");
});
await check("every table these apps added is in the download", async () => {
  await asOwner();
  const { prosrc } = await one(`select prosrc from pg_proc where oid = 'horsegpt.accounts_my_data()'::regprocedure`);
  const dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => f >= "20261226212000" && f < "20261226214000")
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table if not exists horsegpt\w*\.(\w+)/g)].map((m) => m[1]));
  assert(tables.length > 0, "no tables looked at");
  const left = tables.filter((t) => !new RegExp(`\\b${t}\\b`).test(prosrc));
  assert(left.length === 0, `not in the download: ${left.join(", ")}`);
});
await check("a member's download has their own earnings, cards, earned questions, helpers and parent links; a stranger's has none, and nobody learns who paid", async () => {
  await asOwner();
  const [me, buyer, helper, stranger] = [await member({ first_name: "Sampleearner" }), await member({ first_name: "Samplebuyer" }), await member(), await member()];
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await linkParent(me, teen);
  await db.query(`insert into horsegpt.plan_affiliate_earnings (sale_event_id, tier, affiliate_id, buyer_id, entry_kind, plan_slug, net_cents, pool_bps, tier_bps, before_bps, amount_cents, available_on, test_mode)
    values ($1, 1, $2, $3, 'sale', 'plus', 2000, 3333, 4000, 0, 267, current_date, true)`, [randomUUID(), me, buyer]);
  await db.query(`insert into horsegpt.proactive_nudges (user_id, trigger_id, status, channel, card_title) select $1, t.id, 'sent', 'in_app', 'Sample card' from horsegpt.proactive_triggers t limit 1`, [me]);
  await db.query(`insert into horsegpt.proactive_opt_in (user_id, muted_kinds) values ($1, '{show_plan}')`, [me]);
  await db.query(`insert into horsegpt.answer_reward_credits (user_id, gap_key, credits, status) values ($1, 'sample', 1, 'awarded')`, [me]);
  await db.query(`insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)`, [me, helper]);
  await as("authenticated", me);
  await db.query(`select horsegpt.guardian_follow_lock($1, true)`, [teen]);
  const x = await download(me);
  assert(x.invite_earnings_from_plans[0].amount_cents === 267 && x.invite_earnings_from_plans[0].paid_to_me, JSON.stringify(x.invite_earnings_from_plans));
  assert(!has(x, buyer) && !has(x, "Samplebuyer") && !has(x.invite_earnings_from_plans, "plus") && !has(x.invite_earnings_from_plans, "2000"), "the download says who paid, or for what");
  for (const k of ["cards", "card_choices", "earned_questions", "page_helpers", "parent_links", "teen_locks_i_set"]) assert(x[k].length === 1, `${k} has ${x[k].length}`);
  assert(x.teen_locks_i_set[0].follows === true, "the lock is missing");
  const [none, paid] = [await download(stranger), await download(buyer)];
  for (const k of ["invite_earnings_from_plans", "cards", "card_choices", "earned_questions", "page_helpers", "parent_links", "teen_locks_i_set", "child_agreements", "children_taken_off"])
    assert(none[k].length === 0 && paid[k].length === 0, `somebody else's download has ${k}`);
});

await finish();
