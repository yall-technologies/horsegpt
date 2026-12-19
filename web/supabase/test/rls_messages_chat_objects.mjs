// Messages M9 / W20 (20261219121000_horsegpt_messages_chat_objects.sql): polls (one vote per member, change vote,
// close), checklists anyone in the chat ticks, event cards; outsiders see and touch nothing.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_chat_objects.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function club() {
  const [owner, a, out] = [await member(), await member(), await member()];
  const g = await makeGroup(owner, "Object Club", "open");
  await joinActive(g.id, a);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  return { owner, a, out, t };
}
const obj = async (id) => (await rows(`select * from horsegpt.dm_objects_for($1)`, [[id]]))[0]?.object;

await check("poll: double vote counts once, change vote works, close stops votes; outsider can't vote or see (BL-ST-110)", async () => {
  const { owner, a, out, t } = await club();
  await as("authenticated", owner);
  await mustFail(`select horsegpt.dm_poll_create($1, 'Which day?', array['Sat'])`, [t], /HG_POLL_CHOICES/);
  const m = (await one(`select horsegpt.dm_poll_create($1, 'Which day?', array['Sat', 'Sun', ' ']) id`, [t])).id;
  await as("authenticated", a);
  let p = await obj(m);
  assert(p.kind === "poll" && p.options.length === 2, "poll shape wrong");
  const [sat, sun] = p.options.map((o) => o.id);
  await db.query(`select horsegpt.dm_poll_vote($1, $2)`, [m, [sat]]);
  await db.query(`select horsegpt.dm_poll_vote($1, $2)`, [m, [sat]]);
  await mustFail(`select horsegpt.dm_poll_vote($1, $2)`, [m, [sat, sun]], /HG_ONE_CHOICE/);
  p = await obj(m);
  assert(p.options[0].votes === 1 && p.options[0].mine && p.voters === 1, "double vote counted");
  await db.query(`select horsegpt.dm_poll_vote($1, $2)`, [m, [sun]]);
  p = await obj(m);
  assert(p.options[0].votes === 0 && p.options[1].votes === 1, "change vote failed");
  await mustFail(`select horsegpt.dm_poll_close($1)`, [m], /Poll not found/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.dm_poll_close($1)`, [m]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_poll_vote($1, $2)`, [m, [sat]], /HG_POLL_CLOSED/);
  await as("authenticated", out);
  await mustFail(`select horsegpt.dm_poll_vote($1, $2)`, [m, [sat]], /Poll not found/);
  assert(!(await obj(m)), "outsider sees the poll");
});

await check("checklist: anyone in the chat adds and ticks items, who ticked shows; Admin cap holds", async () => {
  const { owner, a, out, t } = await club();
  await as("authenticated", owner);
  const m = (await one(`select horsegpt.dm_checklist_create($1, 'Show packing', array['Halter', 'Hay']) id`, [t])).id;
  await as("authenticated", a);
  const item = (await obj(m)).items[0].id;
  await db.query(`select horsegpt.dm_checklist_tick($1, true)`, [item]);
  await db.query(`select horsegpt.dm_checklist_add($1, 'Water bucket')`, [m]);
  const c = await obj(m);
  assert(c.items.length === 3 && c.items[0].done && c.items[0].done_by, "checklist wrong");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '3'::jsonb where key = 'messages_poll_options_max'`);
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_checklist_add($1, 'Fly spray')`, [m], /HG_TOO_MANY/);
  await as("authenticated", out);
  await mustFail(`select horsegpt.dm_checklist_tick($1, false)`, [item], /Item not found/);
});

await check("event card: shared with its name, place and dates; hidden events refused", async () => {
  const { owner, t } = await club();
  await asOwner();
  const ev = (await one(`insert into horsegpt.events (owner_id, name, slug, starts_on, city, state) values ($1, 'Spring Barrel Race', 'spring-barrel-sample', current_date + 7, 'Sample City', 'TX') returning id`, [owner])).id;
  const hid = (await one(`insert into horsegpt.events (owner_id, name, slug, starts_on) values ($1, 'Hidden Show', 'hidden-sample', current_date + 9) returning id`, [owner])).id;
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.events set hidden_at = now() where id = $1`, [hid]);
  await db.query(`set local session_replication_role = origin`);
  await as("authenticated", owner);
  const m = (await one(`select horsegpt.dm_event_share($1, $2) id`, [t, ev])).id;
  const e = await obj(m);
  assert(e.kind === "event" && e.name === "Spring Barrel Race" && e.place === "Sample City, TX", `event card wrong ${JSON.stringify(e)}`);
  await mustFail(`select horsegpt.dm_event_share($1, $2)`, [t, hid], /Event not found/);
});

await finish();
