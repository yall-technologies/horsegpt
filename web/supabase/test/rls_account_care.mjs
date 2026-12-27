// Looking after an account (migrations 20261226120400 and 120700): signed-in devices, page helpers, taking a child rider off, consents, and a parent's follow lock.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_account_care.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const teenAccount = () => member({ is_18_plus: false, birth_date: birthDate(15) });
const signIn = async (user) => { await asOwner(); return (await one(`insert into auth.sessions (user_id, user_agent) values ($1, 'Test phone') returning id`, [user])).id; };
const onDevice = async (user, session) => {
  await as("authenticated", user);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user, role: "authenticated", session_id: session })]);
};
const followSql = `insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`;

await check("a member sees their own devices, signs out another one, and never the one they are on", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  const [here, tablet, theirs] = [await signIn(a), await signIn(a), await signIn(b)];
  await onDevice(a, here);
  const list = await rows(`select * from horsegpt.my_sign_ins()`);
  assert(list.length === 2 && list[0].id === here && list[0].this_one && !list[1].this_one, JSON.stringify(list));
  assert((await one(`select horsegpt.my_sign_ins_end($1) n`, [theirs])).n === 0, "ended somebody else's");
  assert((await one(`select horsegpt.my_sign_ins_end($1) n`, [here])).n === 0, "ended this one");
  assert((await one(`select horsegpt.my_sign_ins_end($1) n`, [tablet])).n === 1, "didn't end the tablet");
  await signIn(a); await signIn(a);
  await onDevice(a, here);
  assert((await one(`select horsegpt.my_sign_ins_end() n`)).n === 2, "all others");
  await asOwner();
  assert((await rows(`select id from auth.sessions where user_id = any($1)`, [[a, b]])).length === 2, "one each should be left");
});
await check("signed-out people can't call any of it", async () => {
  await as("anon", null);
  for (const f of ["my_sign_ins()", "my_sign_ins_end()", "my_helpers()", "my_child_consents()", "guardian_follow_locks()", "guardian_follow_lock(gen_random_uuid(), true)"])
    await mustFail(`select * from horsegpt.${f}`, [], /permission denied/);
});
await check("a helper is told, both see each other, and either can end it", async () => {
  await asOwner();
  const [owner, helper, other] = [await member(), await member(), await member()];
  await db.query(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm', $1, 'Sample Farm', $2)`, [`sample-${randomUUID().slice(0, 8)}`, owner]);
  await as("authenticated", owner);
  await db.query(`insert into horsegpt.delegates (delegate_id, scope) values ($1, 'pages')`, [helper]);
  assert((await rows(`select * from horsegpt.my_helpers()`))[0].helps_me === true, "owner's list");
  await as("authenticated", helper);
  const [mine] = await rows(`select * from horsegpt.my_helpers()`);
  assert(mine.helps_me === false && mine.pages.length === 1 && mine.pages[0].name === "Sample Farm", JSON.stringify(mine));
  assert((await db.query(`update horsegpt.profiles set about = 'Edited by a helper' where owner_id = $1`, [owner])).rowCount === 1, "helper can't edit");
  await as("authenticated", other);
  assert((await rows(`select * from horsegpt.my_helpers()`)).length === 0, "somebody else sees it");
  assert((await db.query(`delete from horsegpt.delegates where owner_id = $1`, [owner])).rowCount === 0, "somebody else ended it");
  await as("authenticated", helper);
  assert((await db.query(`delete from horsegpt.delegates where owner_id = $1`, [owner])).rowCount === 1, "helper can't leave");
  assert((await db.query(`update horsegpt.profiles set about = 'Again' where owner_id = $1`, [owner])).rowCount === 0, "still edits after leaving");
  await asOwner();
  const told = (await rows(`select user_id u, kind from horsegpt.notifications where kind in ('helper_added', 'helper_left') and user_id = any($1) order by kind`, [[owner, helper]])).map((r) => [r.u, r.kind]);
  assert(JSON.stringify(told) === JSON.stringify([[helper, "helper_added"], [owner, "helper_left"]]), JSON.stringify(told));
});
await check("a helper whose account is paused can still step away, and the owner is told", async () => {
  await asOwner();
  const [owner, helper] = [await member(), await member()];
  await db.query(`insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)`, [owner, helper]);
  await db.query("select set_config('horsegpt.allow_status_change', 'on', true)");
  await db.query(`update horsegpt.accounts set status = 'frozen' where user_id = $1`, [helper]);
  await as("authenticated", helper);
  assert((await db.query(`delete from horsegpt.delegates where owner_id = $1`, [owner])).rowCount === 1, "paused helper can't leave");
  await asOwner();
  assert((await one(`select title from horsegpt.notifications where user_id = $1 and kind = 'helper_left'`, [owner])).title === "A member stopped helping on your pages", "owner not told");
});
await check("a child taken off leaves the list and the count, their name is kept, the consent shows as taken back, and only the parent can do it", async () => {
  await asOwner();
  const [parent, other] = [await member(), await member()];
  await db.query(`update horsegpt.system_settings set value = '1' where key = 'children_per_parent_max'`);
  const add = `select * from horsegpt.guardian_add_child('Sample', 'Child', (current_date - interval '9 years')::date, 'v1')`;
  await as("authenticated", parent);
  const { child_id, profile_id } = await one(add);
  await mustFail(add, [], /HG_CHILD_LIMIT/);
  await as("authenticated", other);
  await mustFail(`select horsegpt.guardian_remove_child($1)`, [child_id], /Not your child/);
  assert((await rows(`select * from horsegpt.my_child_consents()`)).length === 0, "another parent's consents");
  await as("authenticated", parent);
  assert((await rows(`select * from horsegpt.my_children()`)).length === 1, "not listed");
  await db.query(`select horsegpt.guardian_remove_child($1)`, [child_id]);
  assert((await rows(`select * from horsegpt.my_children()`)).length === 0, "still listed");
  const [c] = await rows(`select * from horsegpt.my_child_consents()`);
  assert(c.purpose === "child_account" && c.withdrawn_at, JSON.stringify(c));
  await one(add);
  await asOwner();
  assert((await rows(`select 1 from horsegpt.profiles where id = $1`, [profile_id])).length === 0, "the page is still there");
  const kept = await one(`select first_name, last_name, profile_id from horsegpt_lockbox.child_riders where id = $1`, [child_id]);
  assert(kept.first_name === "Sample" && kept.last_name === "Child" && kept.profile_id === null, "the name was written over: " + JSON.stringify(kept));
});
await check("a parent's follow lock stops new follows both ways, says why only to the teen, and leaves messages locked", async () => {
  await asOwner();
  const [teen, parent, friend, fan] = [await teenAccount(), await member(), await member(), await member()];
  await linkParent(parent, teen);
  await as("authenticated", teen);
  await db.query(followSql, [friend]);
  await as("authenticated", friend);
  await mustFail(`select horsegpt.guardian_follow_lock($1, true)`, [teen], /HG_NOT_PARENT/);
  await as("authenticated", parent);
  assert((await one(`select horsegpt.guardian_follow_lock($1, true) l`, [teen])).l === true, "not locked");
  assert((await one(`select * from horsegpt.guardian_follow_locks()`)).locked === true, "not shown as locked");
  await as("authenticated", fan);
  await mustFail(followSql, [teen], /HG_FOLLOW_CLOSED/);
  await as("authenticated", teen);
  await mustFail(followSql, [fan], /HG_FOLLOW_LOCKED/);
  await mustFail(`select horsegpt.guardian_follow_lock($1, false)`, [teen], /HG_NOT_PARENT/);
  await asOwner();
  const row = await one(`select dm_locked, live_locked, follow_locked from horsegpt.safety_guardian_controls where minor_id = $1`, [teen]);
  assert(row.dm_locked && row.live_locked && row.follow_locked, "a lock was opened: " + JSON.stringify(row));
  assert((await rows(`select 1 from horsegpt.follows where follower = $1`, [teen])).length === 1, "an older follow was dropped");
  await as("authenticated", parent);
  assert((await one(`select horsegpt.guardian_follow_lock($1, false) l`, [teen])).l === false, "still locked");
  await as("authenticated", fan);
  await db.query(followSql, [teen]);
});
await check("with two parents, one opening follows doesn't undo the other's lock; ending the link does", async () => {
  await asOwner();
  const [teen, one1, two, fan] = [await teenAccount(), await member(), await member(), await member()];
  await linkParent(one1, teen); await linkParent(two, teen);
  await as("authenticated", one1);
  await db.query(`select horsegpt.guardian_follow_lock($1, true)`, [teen]);
  await as("authenticated", two);
  assert((await one(`select horsegpt.guardian_follow_lock($1, false) l`, [teen])).l === true, "the other lock went away");
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now() where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1)`, [one1]);
  await as("authenticated", fan);
  await db.query(followSql, [teen]);
});
await check("a block either way ends a helper: no more edits, no more deletes, and it doesn't come back by itself", async () => {
  for (const ownerBlocks of [true, false]) {
    await asOwner();
    const [owner, helper] = [await member(), await member()];
    await db.query(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm', $1, 'Sample Farm', $2)`, [`sample-${randomUUID().slice(0, 8)}`, owner]);
    await db.query(`insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)`, [owner, helper]);
    const [who, whom] = ownerBlocks ? [owner, helper] : [helper, owner];
    const cantAct = async (say) => {
      await as("authenticated", helper);
      assert((await one(`select horsegpt.can_act_for($1) c`, [owner])).c === false, `can act: ${say}`);
      assert((await db.query(`update horsegpt.profiles set about = 'Changed' where owner_id = $1`, [owner])).rowCount === 0, `edits: ${say}`);
      assert((await db.query(`delete from horsegpt.profiles where owner_id = $1`, [owner])).rowCount === 0, `deletes: ${say}`);
    };
    await as("authenticated", who);
    await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [whom]);
    await cantAct("after the block");
    await asOwner();
    assert((await rows(`select 1 from horsegpt.delegates where owner_id = $1`, [owner])).length === 0, "the row stayed");
    await db.query(`insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)`, [owner, helper]);
    await cantAct("a row left over while the block stands");
    await asOwner();
    await db.query(`delete from horsegpt.delegates where owner_id = $1`, [owner]);
    await db.query(`delete from horsegpt.blocks where blocker = $1`, [who]);
    await cantAct("after the block is lifted");
  }
});
await check("the follow stop covers a teen's pages and horses, and a linked parent can still follow all of it", async () => {
  await asOwner();
  const [teen, parent, fan] = [await teenAccount(), await member(), await member()];
  await linkParent(parent, teen);
  const page = (await one(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm', $1, 'Sample Teen Farm', $2) returning id`, [`sample-${randomUUID().slice(0, 8)}`, teen])).id;
  const horse = (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Mare') returning id`, [teen])).id;
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_follow_lock($1, true)`, [teen]);
  const all = [["member", teen], ["profile", page], ["animal", horse]];
  const follow = `insert into horsegpt.follows (target_kind, target_id) values ($1, $2)`;
  await as("authenticated", fan);
  for (const t of all.slice(0, 2)) await mustFail(follow, t, /HG_FOLLOW_CLOSED/);
  await mustFail(follow, all[2], /HG_FOLLOW_CLOSED|row-level security/); // the horse may not be public to follow at all
  await asOwner();
  await mustFail(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'animal', $2)`, [fan, horse], /HG_FOLLOW_CLOSED/);
  await as("authenticated", parent);
  for (const t of all.slice(0, 2)) await db.query(follow, t);
  await asOwner();
  await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'animal', $2)`, [parent, horse]);
});
await finish();
