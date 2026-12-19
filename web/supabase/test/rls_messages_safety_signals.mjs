// Messages M19 / W34 (20261219133000_horsegpt_messages_safety_signals.sql): new-chat safety card (information only),
// block and report together, a yes/no location flag (never the country), and parent insights for the linked parent
// only (time is recorded only for members with a linked parent).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_safety_signals.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate } from "./harness/profiles_social-helpers.mjs";

const TEEN_AGE = 15;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const open = async (from, to) => { await as("authenticated", from); return (await one(`select horsegpt.dm_open($1) t`, [to])).t; };
const follow = async (who, target) => { await as("authenticated", who); await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [target]); };
async function linkParent(parent, child) {
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, child]);
}

await check("safety card: joined month, mutuals, who follows whom; location notice is a yes/no flag only", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await follow(a, c); await follow(b, c); await follow(b, a);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_country_hint('FR')`);
  const t = await open(a, b);
  const card = await one(`select * from horsegpt.dm_new_chat_card($1)`, [t]);
  assert(card.other_user === b && card.mutual_follows === 1 && card.follows_me === true && card.i_follow === false, "card signals wrong");
  assert(card.maybe_abroad === true && card.joined_month, "notice or joined month missing");
  await asOwner();
  const raw = (await db.query(`select r::text x from horsegpt_lockbox.member_abroad r`)).rows.map((x) => x.x).join(" ");
  assert(!raw.includes("FR"), "country code was stored");
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_location_notice_set(false)`);
  assert((await one(`select maybe_abroad from horsegpt.dm_new_chat_card($1)`, [t])).maybe_abroad === false, "notice ignores my choice");
  await as("authenticated", c);
  assert((await db.query(`select * from horsegpt.dm_new_chat_card($1)`, [t])).rows.length === 0, "outsider read the card");
});

await check("block and report: one call files the report and adds the block", async () => {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_block_and_report($1, 'spam', 'selling fake papers')`, [b]);
  await asOwner();
  assert((await db.query(`select 1 from horsegpt.blocks where blocker = $1 and blocked = $2`, [a, b])).rows.length === 1, "block missing");
  assert((await db.query(`select 1 from horsegpt.reports where reporter = $1 and target_id = $2`, [a, b])).rows.length === 1, "report missing");
  await as("authenticated", a);
  assert((await one(`select horsegpt.dm_can_message($1) w`, [b])).w === "unavailable", "blocked member still reachable");
});

await check("parent insights: linked parent sees time and new contacts; nobody else; time only kept for linked teens", async () => {
  const [parent, kid, kid2, adult] = [await member(), await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }),
    await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) }), await member()];
  await linkParent(parent, kid);
  await as("authenticated", kid);
  await db.query(`select horsegpt.dm_time_add('chats', 60)`);
  await db.query(`select horsegpt.dm_time_add('chats', 100000)`);
  await open(kid, kid2);
  await as("authenticated", adult);
  await db.query(`select horsegpt.dm_time_add('chats', 60)`);
  await as("authenticated", parent);
  const ins = (await one(`select horsegpt.guardian_teen_insights($1) j`, [kid])).j;
  assert(ins.time[0].minutes === 3 && ins.new_contacts.some((c) => c.user_id === kid2), `insights wrong: ${JSON.stringify(ins)}`);
  await as("authenticated", adult);
  await mustFail(`select horsegpt.guardian_teen_insights($1)`, [kid], /HG_NOT_PARENT/);
  await asOwner();
  assert((await db.query(`select 1 from horsegpt_lockbox.member_time_daily d join horsegpt_lockbox.links l on l.link_id = d.link_id where l.user_id = $1`, [adult])).rows.length === 0,
    "time kept for an adult with no parent");
});

await finish();
