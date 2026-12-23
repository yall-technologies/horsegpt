// Database tests for Kinnon's parent rule on private messages (D-44, migration 20261223081000).
// The same rule must hold in every message system: private messages, BarnLine, barn messages and coach voice notes.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_minor_messages.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, linkParent, page } from "./harness/profiles_social-helpers.mjs";

const teenAccount = () => member({ is_18_plus: false, birth_date: birthDate(15) });
const canMessage = async (from, to) => {
  await as("authenticated", from);
  return (await one(`select horsegpt.dm_can_message($1) w`, [to])).w;
};
const follow = async (who, whom) => {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1) on conflict do nothing`, [whom]);
};
const endLinks = async () => {
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
};
async function people() {
  await asOwner();
  return { adult: await member(), teen: await teenAccount(), parent: await member() };
}

await check("teen follows the adult: still blocked until a parent is linked, both directions", async () => {
  const { adult, teen, parent } = await people();
  await follow(teen, adult);
  assert(await canMessage(adult, teen) === "youth_rule", "adult to teen open without a parent");
  assert(await canMessage(teen, adult) === "youth_rule", "teen to adult open without a parent");
  await asOwner();
  await linkParent(parent, teen);
  assert(await canMessage(adult, teen) === "ok", "adult to teen closed with a parent");
  assert(await canMessage(teen, adult) === "ok", "teen to adult closed with a parent");
});

await check("a linked parent alone is not enough: the teen must follow or share a team; an adult's follow doesn't count", async () => {
  const { adult, teen, parent } = await people();
  await linkParent(parent, teen);
  await follow(adult, teen);
  assert(await canMessage(adult, teen) === "youth_rule", "adult's own follow opened the chat");
});

await check("the parent and their own teen can always message; an unapproved link doesn't count", async () => {
  const { teen, parent } = await people();
  await linkParent(parent, teen);
  assert(await canMessage(parent, teen) === "ok" && await canMessage(teen, parent) === "ok", "parent blocked");
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set approved_at = null`);
  assert(await canMessage(parent, teen) === "youth_rule", "unapproved link counted");
});

await check("under 13: only their own parent, even when the child follows the adult", async () => {
  await asOwner();
  const [adult, child, friend, parent] = [await member(), await teenAccount(), await teenAccount(), await member()];
  // sign-up refuses under 13, so the test sets the age directly
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.accounts set adult_on = $2::date + interval '18 years' where user_id = $1`, [child, birthDate(11)]);
  await db.query(`set local session_replication_role = origin`);
  await linkParent(parent, child);
  await follow(child, adult);
  await follow(child, friend);
  await follow(friend, child);
  assert(await canMessage(adult, child) === "youth_rule", "adult reaches an under-13");
  assert(await canMessage(child, friend) === "youth_rule", "under-13 reaches another member");
  assert(await canMessage(parent, child) === "ok", "own parent blocked");
});

await check("two teens: follow opens it without a parent; a teen with no birthday on file counts as a minor", async () => {
  const { adult, teen } = await people();
  const friend = await teenAccount();
  const noBirthday = await member({ is_18_plus: false, age_group: "13_17" });
  await follow(teen, friend);
  await follow(friend, teen);
  assert(await canMessage(teen, friend) === "ok", "teens who follow each other blocked");
  assert(await canMessage(adult, noBirthday) === "youth_rule", "teen with no birthday treated as an adult");
});

await check("every send is checked: ending the parent link stops a chat that is already open", async () => {
  const { adult, teen, parent } = await people();
  await linkParent(parent, teen);
  await follow(teen, adult);
  await as("authenticated", adult);
  const dm = (await one(`select horsegpt.dm_open($1) t`, [teen])).t;
  const line = (await one(`select horsegpt.barnline_open_thread($1) t`, [teen])).t;
  await db.query(`select horsegpt.dm_send($1, 'entry fees are due', '[]', null)`, [dm]);
  await db.query(`select horsegpt.barnline_send($1, 'gate opens at 7', false)`, [line]);
  await endLinks();
  await as("authenticated", adult);
  await mustFail(`select horsegpt.dm_send($1, 'hi', '[]', null)`, [dm], /youth_rule/);
  await mustFail(`select horsegpt.barnline_send($1, 'hi', false)`, [line], /youth_rule/);
});

await check("BarnLine: adult can't open a chat with a teen; a block stops sends; an outsider can't send", async () => {
  const { adult, teen, parent } = await people();
  await as("authenticated", adult);
  await mustFail(`select horsegpt.barnline_open_thread($1)`, [teen], /youth_rule/);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.barnline_open_thread($1)`, [adult], /youth_rule/);
  await as("authenticated", adult);
  const line = (await one(`select horsegpt.barnline_open_thread($1) t`, [parent])).t;
  await db.query(`select horsegpt.barnline_send($1, 'adults are fine', false)`, [line]);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.barnline_send($1, 'not my chat', false)`, [line], /.+/);
  await as("authenticated", parent);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [adult]);
  await as("authenticated", adult);
  await mustFail(`select horsegpt.barnline_send($1, 'still there?', false)`, [line], /blocked/);
});

await check("the linked parent sees BarnLine messages in the teen's activity, both directions; another adult can't look", async () => {
  const { adult, teen, parent } = await people();
  await linkParent(parent, teen);
  await follow(teen, adult);
  await as("authenticated", adult);
  const line = (await one(`select horsegpt.barnline_open_thread($1) t`, [teen])).t;
  await db.query(`select horsegpt.barnline_send($1, 'from the coach', false)`, [line]);
  await as("authenticated", teen);
  await db.query(`select horsegpt.barnline_send($1, 'from the teen', false)`, [line]);
  await as("authenticated", parent);
  const seen = (await db.query(`select kind, detail from horsegpt.guardian_teen_activity($1, 50)`, [teen])).rows;
  assert(seen.some((r) => r.kind === "direct_message_received" && /from the coach/.test(r.detail)), "message to the teen missing");
  assert(seen.some((r) => r.kind === "direct_message" && /from the teen/.test(r.detail)), "message from the teen missing");
  await as("authenticated", adult);
  await mustFail(`select * from horsegpt.guardian_teen_activity($1, 50)`, [teen], /.+/);
});

await check("sharing a team counts like a follow, and still needs the parent", async () => {
  const { adult, teen, parent } = await people();
  const farm = await page(adult);
  await asOwner();
  const no = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [teen])).member_no;
  await as("authenticated", adult);
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [farm, no]);
  await asOwner();
  await linkParent(parent, teen);
  assert(await canMessage(adult, teen) === "youth_rule", "an unanswered team invite opened the chat");
  await endLinks();
  await db.query(`update horsegpt.org_members set status = 'active' where profile_id = $1 and user_id = $2`, [farm, teen]);
  assert(await canMessage(adult, teen) === "youth_rule", "team alone opened the chat");
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = null`);
  assert(await canMessage(adult, teen) === "ok", "team and parent, still closed");
});

await check("the rule helpers can't be called from the app or signed out", async () => {
  const { adult, teen } = await people();
  for (const role of ["authenticated", "anon"]) {
    await as(role, role === "anon" ? null : adult);
    await mustFail(`select horsegpt.is_linked_parent($1, $2)`, [adult, teen], /permission denied/);
    await mustFail(`select horsegpt.youth_message_rule($1, $2)`, [adult, teen], /permission denied/);
    await mustFail(`select horsegpt.contact_can_reach($1)`, [teen], /permission denied/);
  }
});

await finish();
