// Messages M13 / W27 (20261219126000_horsegpt_messages_groups_plus.sql): tags (mine, or anyone's as a chat admin),
// @tag mentions, welcome note, invite links that follow the Group's own join rule, chat member list.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_groups_plus.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const linkOf = async (u) => { await asOwner(); return (await one(`select link_id from horsegpt_lockbox.links where user_id = $1`, [u])).link_id; };
async function club(rule = "open") {
  const [owner, a, b] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Tag Club", rule, "members");
  for (const who of [a, b]) await joinActive(g.id, who);
  const t = {};
  for (const who of [owner, a, b]) { await as("authenticated", who); t.id = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t; }
  return { owner, a, b, g, t: t.id };
}

await check("tags: members tag themselves; only chat admins tag others; the member list shows them", async () => {
  const { owner, a, b, t } = await club();
  const bl = await linkOf(b);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_label_set($1, null, 'Vet', 'Doc')`, [t]);
  await mustFail(`select horsegpt.dm_label_set($1, $2, 'Farrier', null)`, [t, bl], /HG_NOT_ALLOWED/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_label_set($1, $2, 'Farrier', null)`, [t, bl]);
  const list = await rows(`select * from horsegpt.dm_chat_members($1)`, [t]);
  assert(list[0].role === "owner" && list.some((m) => m.label === "Vet" && m.nickname === "Doc") && list.some((m) => m.label === "Farrier"), `list wrong ${JSON.stringify(list)}`);
});

await check("@vet alerts everyone tagged Vet in the chat, not the sender", async () => {
  const { a, b, t } = await club();
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_label_set($1, null, 'vet', null)`, [t]);
  await as("authenticated", b);
  const m = (await one(`select horsegpt.dm_send_ex($1, 'Can the @Vet look at the bay mare?', '[]'::jsonb) id`, [t])).id;
  await asOwner();
  const al = await linkOf(a);
  const hits = await rows(`select link_id from horsegpt_lockbox.dm_mentions where message_id = $1`, [m]);
  assert(hits.length === 1 && hits[0].link_id === al, `role mention wrong ${JSON.stringify(hits)}`);
});

await check("welcome note: chat admins write it, members read it", async () => {
  const { owner, a, t } = await club();
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_welcome_set($1, 'Hi')`, [t], /HG_NOT_ALLOWED/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_welcome_set($1, ' Read the pinned schedule first. ')`, [t]);
  await as("authenticated", a);
  assert((await one(`select horsegpt.dm_welcome($1) w`, [t])).w === "Read the pinned schedule first.", "welcome wrong");
});

await check("invite links: admins only; open group joins at once, ask-to-join makes a request; reset kills the old link", async () => {
  const open = await club("open");
  const ask = await club("ask");
  const [x, y] = [await member(), await member()];
  await as("authenticated", open.a);
  await mustFail(`select horsegpt.dm_invite_link($1)`, [open.t], /HG_NOT_ALLOWED/);
  await as("authenticated", open.owner);
  const tok = (await one(`select horsegpt.dm_invite_link($1) k`, [open.t])).k;
  assert((await one(`select horsegpt.dm_invite_link($1) k`, [open.t])).k === tok, "link changed without reset");
  await as("authenticated", x);
  const seen = await one(`select * from horsegpt.dm_invite_open($1)`, [tok]);
  assert(seen.name === "Tag Club" && !seen.in_it, "open view wrong");
  assert((await one(`select horsegpt.dm_invite_join($1) s`, [tok])).s === "active", "open join failed");
  assert((await one(`select horsegpt.dm_thread_access($1) ok`, [open.t])).ok, "joined member can't read the chat");
  await as("authenticated", ask.owner);
  const tok2 = (await one(`select horsegpt.dm_invite_link($1) k`, [ask.t])).k;
  await as("authenticated", y);
  assert((await one(`select horsegpt.dm_invite_join($1) s`, [tok2])).s === "requested", "ask-to-join skipped the request");
  assert(!(await one(`select horsegpt.dm_thread_access($1) ok`, [ask.t])).ok, "requester reads the chat");
  await as("authenticated", ask.owner);
  const tok3 = (await one(`select horsegpt.dm_invite_link($1, true) k`, [ask.t])).k;
  assert(tok3 !== tok2, "reset kept the old link");
  await as("authenticated", y);
  await mustFail(`select horsegpt.dm_invite_join($1)`, [tok2], /HG_LINK_GONE/);
  await as("authenticated", x);
  const dm = (await one(`select horsegpt.dm_open($1) t`, [y])).t;
  await mustFail(`select horsegpt.dm_invite_link($1)`, [dm], /HG_NOT_ALLOWED|HG_GROUPS_ONLY/);
});

await finish();
