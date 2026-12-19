// Messages change file M7 (20261219116000_horsegpt_messages_voice_search.sql): voice messages with transcripts, files in
// group chats, one attachment rule, and search over my own conversations only.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_voice_search.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function dmPair() {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  return { a, b, t };
}

await check("voice message: sends, sender adds the transcript later, the other member reads it", async () => {
  const { a, b, t } = await dmPair();
  await as("authenticated", a);
  const att = JSON.stringify([{ kind: "voice", path: `${t}/${a}/note.webm`, seconds: 7 }]);
  const id = (await one(`select horsegpt.dm_send_ex($1, null, $2::jsonb) id`, [t, att])).id;
  await db.query(`select horsegpt.dm_set_transcript($1, 'The farrier comes Tuesday')`, [id]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.dm_set_transcript($1, 'changed')`, [id], /Message not found/);
  const m = (await rows(`select * from horsegpt.dm_messages_ex($1)`, [t]))[0];
  assert(m.transcript === "The farrier comes Tuesday" && m.attachments[0].kind === "voice", "voice message wrong");
  assert((await rows(`select * from horsegpt.dm_search('farrier')`)).length === 1, "transcript not searchable");
});

await check("one attachment rule: wrong folder or unknown kind refused in 1:1 and group chats", async () => {
  const { a, t } = await dmPair();
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_send_ex($1, 'x', $2::jsonb)`, [t, JSON.stringify([{ kind: "voice", path: `other/${a}/n.webm` }])], /HG_BAD_ATTACHMENT/);
  await mustFail(`select horsegpt.dm_send($1, 'x', $2::jsonb)`, [t, JSON.stringify([{ kind: "exe", path: `${t}/${a}/n.exe` }])], /HG_BAD_ATTACHMENT/);
  const g = await makeGroup(a, "Files Club", "open");
  await as("authenticated", a);
  const gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'flyer', $2::jsonb)`, [gt, JSON.stringify([{ kind: "photo", path: `${gt}/${a}/flyer.jpg` }])]);
});

await check("group members can add and open files in the group's folder; outsiders can't", async () => {
  const [owner, rider, outsider] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Upload Club", "open");
  await joinActive(g.id, rider);
  await as("authenticated", owner);
  const gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await asOwner();
  await db.query(`insert into storage.buckets (id, name) values ('dm-media', 'dm-media') on conflict do nothing`);
  await as("authenticated", rider);
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('dm-media', $1, $2)`, [`${gt}/${rider}/pattern.jpg`, rider]);
  await as("authenticated", owner);
  assert((await rows(`select 1 from storage.objects where bucket_id = 'dm-media' and name = $1`, [`${gt}/${rider}/pattern.jpg`])).length === 1, "member can't open group file");
  await as("authenticated", outsider);
  assert((await rows(`select 1 from storage.objects where bucket_id = 'dm-media' and name = $1`, [`${gt}/${rider}/pattern.jpg`])).length === 0, "outsider opens group file");
  await mustFail(`insert into storage.objects (bucket_id, name, owner) values ('dm-media', $1, $2)`, [`${gt}/${outsider}/x.jpg`, outsider], /row-level security/);
});

await check("search finds words in my messages and transcripts, never in other people's chats", async () => {
  const { a, b, t } = await dmPair();
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_send_ex($1, 'Coggins papers are in the truck')`, [t]);
  const { a: c, t: other } = await dmPair();
  await as("authenticated", c);
  await db.query(`select horsegpt.dm_send_ex($1, 'Coggins due next week')`, [other]);
  await as("authenticated", b);
  const hits = await rows(`select * from horsegpt.dm_search('coggins')`);
  assert(hits.length === 1 && hits[0].thread_id === t && hits[0].title, `search wrong ${hits.length}`);
  assert((await rows(`select * from horsegpt.dm_search('c')`)).length === 0, "one letter searched");
});

await finish();
