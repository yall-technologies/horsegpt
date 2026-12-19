// Messages change file M5 (20261219114000_horsegpt_messages_page_channels.sql): page updates to followers, the page's
// customer inbox, the minor rule on the inbox, and text opt-ins with the owner's "text from my phone" list.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_page_channels.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate, page } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const teen = () => member({ is_18_plus: false, birth_date: birthDate(15) });
async function follow(who, pid) {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pid]);
}
async function addStaff(owner, pid, who) {
  await asOwner();
  const no = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [who])).member_no;
  await as("authenticated", owner);
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [pid, no]);
  await as("authenticated", who);
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
}
async function phones(entries) {
  await asOwner();
  await db.query(`alter table auth.users add column if not exists phone text, add column if not exists phone_confirmed_at timestamptz`);
  for (const [uid, phone, confirmed] of entries) {
    await db.query(`update auth.users set phone = $2, phone_confirmed_at = case when $3 then now() end where id = $1`, [uid, phone, confirmed]);
  }
}

await check("page update reaches every follower; only the team posts; non-followers can't read", async () => {
  const owner = await member();
  const pid = await page(owner);
  const [f1, f2, stranger] = [await member(), await member(), await member()];
  await follow(f1, pid); await follow(f2, pid);
  await as("authenticated", owner);
  const u = await one(`select * from horsegpt.page_update_send($1, 'Stallion booked out for May', false)`, [pid]);
  assert(u.in_app_count === 2 && u.text_count === 0, `reach wrong ${JSON.stringify(u)}`);
  const reach = await rows(`select * from horsegpt.page_update_reach($1)`, [pid]);
  assert(reach.length === 1 && reach[0].message_id === u.message_id && reach[0].in_app_count === 2, "reach list wrong");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.notifications where kind = 'page_update' and user_id = any($1)`, [[f1, f2]])).n === 2, "followers not told");
  await as("authenticated", f1);
  const t = (await one(`select horsegpt.dm_page_open($1) t`, [pid])).t;
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 1, "follower can't read the update");
  await mustFail(`select horsegpt.dm_send_ex($1, 'hi all')`, [t], /HG_NOT_TEAM/);
  assert((await rows(`select * from horsegpt.dm_inbox_ex('groups')`)).some((r) => r.kind === "page_channel"), "channel not in Groups tab");
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.dm_page_open($1)`, [pid], /HG_NOT_FOLLOWING/);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 0, "non-follower reads channel");
  await mustFail(`select horsegpt.page_update_send($1, 'spam')`, [pid], /HG_NOT_TEAM/);
  assert((await rows(`select * from horsegpt.page_update_reach($1)`, [pid])).length === 0, "outsider reads reach");
});

await check("the same update sent twice from the phone is stored once", async () => {
  const owner = await member();
  const pid = await page(owner);
  const cid = randomUUID();
  await as("authenticated", owner);
  const a = await one(`select * from horsegpt.page_update_send($1, 'Open house Saturday', false, $2)`, [pid, cid]);
  const b = await one(`select * from horsegpt.page_update_send($1, 'Open house Saturday', false, $2)`, [pid, cid]);
  assert(a.update_id === b.update_id && a.message_id === b.message_id, "double update");
});

await check("customer inbox: customer and page team talk; owner is told; outsiders can't read", async () => {
  const owner = await member();
  const staff = await member();
  const pid = await page(owner);
  await addStaff(owner, pid, staff);
  const [customer, outsider] = [await member(), await member()];
  await as("authenticated", customer);
  const t = (await one(`select horsegpt.dm_page_inbox_open($1) t`, [pid])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'Is the gelding still for sale?')`, [t]);
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.notifications where kind = 'page_inbox' and user_id = $1`, [owner])).n === 1, "owner not told");
  await as("authenticated", staff);
  const list = await rows(`select * from horsegpt.page_inbox($1)`, [pid]);
  assert(list.length === 1 && list[0].customer_id === customer && list[0].unread === 1, "team inbox wrong");
  await db.query(`select horsegpt.dm_send_ex($1, 'Yes, come see him')`, [t]);
  await as("authenticated", customer);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 2, "customer can't see the reply");
  await as("authenticated", outsider);
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 0, "outsider reads inbox");
  assert((await rows(`select * from horsegpt.page_inbox($1)`, [pid])).length === 0, "outsider lists inbox");
  await as("authenticated", owner);
  await mustFail(`select horsegpt.dm_page_inbox_open($1)`, [pid], /HG_SELF/);
});

await check("minor rule on the page inbox; minors still read a page's updates", async () => {
  const owner = await member();
  const parent = await member();
  const pid = await page(owner);
  const ppid = await page(parent);
  const kid = await teen();
  await as("authenticated", kid);
  await mustFail(`select horsegpt.dm_page_inbox_open($1)`, [pid], /youth_rule/);
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, kid]);
  await as("authenticated", kid);
  await db.query(`select horsegpt.dm_page_inbox_open($1)`, [ppid]);
  await follow(kid, pid);
  await as("authenticated", owner);
  await db.query(`select * from horsegpt.page_update_send($1, 'Youth clinic Friday')`, [pid]);
  await as("authenticated", kid);
  const t = (await one(`select horsegpt.dm_page_open($1) t`, [pid])).t;
  assert((await rows(`select * from horsegpt.dm_messages_ex($1)`, [t])).length === 1, "minor can't read updates");
});

await check("texts: opt-in needs a follow; owner list leaves out stopped, do-not-contact and unconfirmed phones", async () => {
  const owner = await member();
  const staff = await member();
  const pid = await page(owner);
  await addStaff(owner, pid, staff);
  const [yes, stopped, dnc, unconfirmed, notFollowing] = [await member(), await member(), await member(), await member(), await member()];
  await phones([[yes, "+15555550101", true], [stopped, "+15555550102", true], [dnc, "+15555550103", true], [unconfirmed, "+15555550104", false]]);
  for (const m of [yes, stopped, dnc, unconfirmed]) {
    await follow(m, pid);
    await as("authenticated", m);
    await db.query(`select horsegpt.text_optin_set($1, true)`, [pid]);
  }
  await as("authenticated", notFollowing);
  await mustFail(`select horsegpt.text_optin_set($1, true)`, [pid], /HG_NOT_FOLLOWING/);
  await as("authenticated", stopped);
  await db.query(`select horsegpt.text_optin_set($1, false)`, [pid]);
  const st = await one(`select * from horsegpt.text_optin_state($1)`, [pid]);
  assert(st.texts_on === false && st.consent_text.length > 20, "state wrong");
  await as("authenticated", dnc);
  await db.query(`insert into horsegpt.contact_optouts (all_businesses) values (true)`);
  await as("authenticated", owner);
  const list = await rows(`select * from horsegpt.text_list($1)`, [pid]);
  assert(list.length === 1 && list[0].phone === "+15555550101", `text list wrong ${list.length}`);
  const c = await one(`select * from horsegpt.page_channel_counts($1)`, [pid]);
  assert(c.followers === 4 && c.text_optins === 1, "counts wrong");
  const u = await one(`select * from horsegpt.page_update_send($1, 'Hay sale today', true)`, [pid]);
  assert(u.text_count === 1, "text count wrong");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.audit_log where action = 'messages.text_list' and actor = $1`, [owner])).n === 1, "list read not logged");
  await as("authenticated", staff);
  await mustFail(`select * from horsegpt.text_list($1)`, [pid], /HG_NOT_OWNER/);
  await as("authenticated", yes);
  await mustFail(`select 1 from horsegpt_lockbox.text_optins limit 1`, [], /permission denied/);
  await mustFail(`select * from horsegpt.page_text_recipients($1)`, [pid], /permission denied/);
});

await finish();
