// Messages W28 (20261219127000_horsegpt_messages_topics_communities.sql): topics in group chats (any member starts,
// starter or chat admin closes, a closed topic refuses posts, the General stream leaves topic posts out unless topics
// are off) and Community homes (only groups the viewer may see; only a group's owner or admin adds it).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_topics.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function club(name = "Topic Club", visibility = "members") {
  const [owner, a, b] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, name, "open", visibility);
  for (const who of [a, b]) await joinActive(g.id, who);
  const t = {};
  for (const who of [owner, a, b]) { await as("authenticated", who); t.id = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t; }
  return { owner, a, b, g, t: t.id };
}

await check("topics: members start them, posts land in the topic and leave the General stream", async () => {
  const { a, b, t } = await club();
  await as("authenticated", a);
  const topic = (await one(`select horsegpt.dm_topic_create($1, 'Hauling', array['Trailer', ' trailer ', 'Saturday']) id`, [t])).id;
  await db.query(`select horsegpt.dm_send_v2($1, 'General hello')`, [t]);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_topic_post($1, 'Room for two in my trailer')`, [topic]);
  const inTopic = await rows(`select body from horsegpt.dm_topic_messages($1)`, [topic]);
  const general = await rows(`select body from horsegpt.dm_thread_messages($1)`, [t]);
  assert(inTopic.length === 1 && inTopic[0].body === "Room for two in my trailer", `topic wrong ${JSON.stringify(inTopic)}`);
  assert(general.every((m) => m.body !== "Room for two in my trailer") && general.some((m) => m.body === "General hello"), "general wrong");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_members set last_read_at = now() - interval '1 hour' where thread_id = $1`, [t]);
  await as("authenticated", a);
  const list = await rows(`select * from horsegpt.dm_topics_list($1, 'trailer')`, [t]);
  assert(list.length === 1 && list[0].posts === 1 && list[0].tags.length === 2 && list[0].unread === 1, `list wrong ${JSON.stringify(list)}`);
});

await check("closing: starter or chat admin only; a closed topic refuses posts; reopening lets them in", async () => {
  const { owner, a, b, t } = await club();
  await as("authenticated", a);
  const topic = (await one(`select horsegpt.dm_topic_create($1, 'For sale') id`, [t])).id;
  await as("authenticated", b);
  await mustFail(`select horsegpt.dm_topic_close($1, true)`, [topic], /HG_NOT_ALLOWED/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_topic_close($1, true)`, [topic]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.dm_topic_post($1, 'Still for sale?')`, [topic], /HG_TOPIC_CLOSED/);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_topic_close($1, false)`, [topic]);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_topic_post($1, 'Still for sale?')`, [topic]);
});

await check("topics off: the General stream shows every post again; outsiders see no topics", async () => {
  const { a, t } = await club();
  const outsider = await member();
  await as("authenticated", a);
  const topic = (await one(`select horsegpt.dm_topic_create($1, 'Results') id`, [t])).id;
  await db.query(`select horsegpt.dm_topic_post($1, 'Placed third')`, [topic]);
  await as("authenticated", outsider);
  assert((await rows(`select * from horsegpt.dm_topics_list($1)`, [t])).length === 0, "outsider saw topics");
  await mustFail(`select horsegpt.dm_topic_post($1, 'hi')`, [topic], /HG_NOT_FOUND/);
  await asOwner();
  await db.query(`update horsegpt.feature_switches set enabled = false where key = 'messages_topics_on'`);
  await as("authenticated", a);
  const general = await rows(`select body from horsegpt.dm_thread_messages($1)`, [t]);
  assert(general.some((m) => m.body === "Placed third"), "post hidden with topics off");
  await asOwner();
  await db.query(`update horsegpt.feature_switches set enabled = true where key = 'messages_topics_on'`);
});

await check("communities: group owner adds own group; others can't; home shows only groups the viewer may see", async () => {
  const one1 = await club("Hauling Club");
  const two = await club("Hidden Club", "hidden");
  const viewer = await member();
  await as("authenticated", one1.owner);
  const c = (await one(`select horsegpt.community_create('Sample Circuit', 'Shows all summer') id`)).id;
  await db.query(`select horsegpt.community_group_set($1, $2, true)`, [c, one1.g.id]);
  await mustFail(`select horsegpt.community_group_set($1, $2, true)`, [c, two.g.id], /HG_NOT_ALLOWED/);
  await as("authenticated", one1.a);
  await mustFail(`select horsegpt.community_group_set($1, $2, false)`, [c, one1.g.id], /HG_NOT_ALLOWED/);
  await asOwner();
  await db.query(`insert into horsegpt.community_groups (community_id, group_id) values ($1, $2)`, [c, two.g.id]);
  await as("authenticated", viewer);
  const home = (await one(`select horsegpt.community_home($1) h`, [c])).h;
  assert(home.name === "Sample Circuit" && home.groups.length === 1 && home.groups[0].id === one1.g.id && !home.groups[0].in_it, `home wrong ${JSON.stringify(home)}`);
  await as("authenticated", one1.a);
  assert((await rows(`select * from horsegpt.communities_mine()`)).some((r) => r.id === c), "member's communities missing");
});

await finish();
