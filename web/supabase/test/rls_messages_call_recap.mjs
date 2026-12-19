// Messages W26 (20261219125000_horsegpt_messages_call_recap.sql): no recap without everyone's yes; a no stops new
// lines at once; only people on the call read the recap; lines are words only.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_call_recap.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const member = async (extra) => { await asOwner(); return newMember(extra); };
async function liveCall() {
  const [owner, a, b, out] = [await member(), await member(), await member(), await member()];
  const g = await makeGroup(owner, "Recap Club", "open");
  await joinActive(g.id, a);
  await joinActive(g.id, b);
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  const c = (await one(`select horsegpt.call_start($1, 'voice') id`, [t])).id;
  for (const who of [a, b]) { await as("authenticated", who); await db.query(`select horsegpt.call_join($1)`, [c]); }
  return { owner, a, b, out, c };
}
const yes = async (who, c, v = true) => { await as("authenticated", who); await db.query(`select horsegpt.call_recap_consent($1, $2)`, [c, v]); };

await check("no recap until EVERY person on the call says yes; a later no stops new lines at once", async () => {
  const { owner, a, b, c } = await liveCall();
  await yes(owner, c);
  await yes(a, c);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.call_recap_add($1, 'Farrier Tuesday')`, [c], /HG_RECAP_NO/);
  const st = await one(`select * from horsegpt.call_recap_status($1)`, [c]);
  assert(st.agreed === 2 && st.people === 3 && !st.ready, `status wrong ${JSON.stringify(st)}`);
  await yes(b, c);
  await as("authenticated", owner);
  await db.query(`select horsegpt.call_recap_add($1, 'Farrier comes Tuesday at nine')`, [c]);
  await yes(b, c, false);
  await as("authenticated", a);
  await mustFail(`select horsegpt.call_recap_add($1, 'Order hay')`, [c], /HG_RECAP_NO/);
});

await check("after the call: the recap is made from the lines, read only by people who were on it", async () => {
  const { owner, a, b, out, c } = await liveCall();
  for (const who of [owner, a, b]) await yes(who, c);
  await as("authenticated", a);
  await db.query(`select horsegpt.call_recap_add($1, 'I will order twenty bales')`, [c]);
  await mustFail(`select * from horsegpt.call_recap_text($1)`, [c], /HG_RECAP_NO/);
  for (const who of [owner, a, b]) { await as("authenticated", who); await db.query(`select horsegpt.call_leave($1)`, [c]); }
  await as("authenticated", owner);
  const lines = (await db.query(`select * from horsegpt.call_recap_text($1)`, [c])).rows;
  assert(lines.length === 1 && lines[0].text === "I will order twenty bales", "lines wrong");
  await mustFail(`select horsegpt.call_recap_save($1, 'Planted words', '[]'::jsonb)`, [c], /permission denied/);
  await as("service_role", null);
  await db.query(`select horsegpt.call_recap_save($1, 'Hay is ordered.', $2::jsonb)`, [c, JSON.stringify([{ text: "Order twenty bales", who: "", when: "" }])]);
  await as("authenticated", b);
  const r = await one(`select * from horsegpt.call_recap_get($1)`, [c]);
  assert(r.summary === "Hay is ordered." && r.todos[0].barn_task_ref === null && r.transcript.includes("twenty bales"), `recap wrong ${JSON.stringify(r)}`);
  await as("authenticated", out);
  await mustFail(`select * from horsegpt.call_recap_get($1)`, [c], /Call not found/);
  await mustFail(`select horsegpt.call_recap_consent($1, true)`, [c], /Call not found/);
});

await check("a call nobody else joined never gets a recap", async () => {
  const solo = await member();
  const other = await member();
  await as("authenticated", solo);
  const t = (await one(`select horsegpt.dm_open($1) t`, [other])).t;
  const c = (await one(`select horsegpt.call_start($1, 'voice') id`, [t])).id;
  await yes(solo, c);
  await as("authenticated", solo);
  await mustFail(`select horsegpt.call_recap_add($1, 'Hello?')`, [c], /HG_RECAP_NO/);
});

await finish();
