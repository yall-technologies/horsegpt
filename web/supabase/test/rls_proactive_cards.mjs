// Cards that think ahead (migration 20261226120000): made from a member's own records only, private, once each, and the member stays in charge.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_proactive_cards.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const horse = async (owner) => (await one(
  `insert into horsegpt.animals (name, owner_id, breed, color, foal_year, sire, dam) values ('Sample Horse', $1, 'Quarter Horse', 'Bay', 2018, 'Sample Sire', 'Sample Dam') returning id`, [owner])).id;
const care = async (animal, by, kind, days) => (await one(
  `insert into horsegpt.care_records (animal_id, created_by, kind, area_code, title, occurred_on, next_due_on) values ($1, $2, $3, (select k.area_code from horsegpt.care_record_kinds k where k.kind = $3 limit 1), 'Sample care', current_date - 40, current_date + $4::int) returning id`, [animal, by, kind, days])).id;
const look = async (user) => { // the wait between looks is a setting; here each look counts
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'proactive_refresh_minutes'`);
  await as("authenticated", user);
  await db.query(`select horsegpt.proactive_refresh()`);
  return rows(`select * from horsegpt.proactive_cards()`);
};
const setUp = async () => { await asOwner(); const [a, b] = [await member(), await member()]; const h = await horse(a); return { a, b, h }; };

await check("care coming due makes one card, however often they look, and only the owner sees it", async () => {
  const { a, b, h } = await setUp();
  await care(h, a, "farrier", 3);
  await care(h, a, "vaccine", 200);
  const first = await look(a);
  assert(first.filter((c) => c.slug === "care_due").length === 1, JSON.stringify(first));
  assert((await look(a)).length === first.length, "a second look made more");
  assert((await look(b)).length === 0, "somebody else has cards");
  await mustFail(`select horsegpt.proactive_act($1, 'done')`, [first[0].id], /HG_NOT_FOUND/);
  await mustFail(`select * from horsegpt._proactive_found($1)`, [a], /permission denied/);
});
await check("done, later and not for me take it away; undo brings it back; a closed one doesn't return by itself", async () => {
  const { a, h } = await setUp();
  await care(h, a, "farrier", 3);
  const [card] = (await look(a)).filter((c) => c.slug === "care_due");
  const showing = async () => (await rows(`select * from horsegpt.proactive_cards()`)).some((c) => c.id === card.id);
  for (const act of ["done", "snooze", "dismiss"]) {
    await db.query(`select horsegpt.proactive_act($1, $2)`, [card.id, act]);
    assert(!(await showing()), `${act} left it up`);
    if (act !== "snooze") assert(!(await look(a)).some((c) => c.slug === "care_due"), `${act}: it came back`);
    await db.query(`select horsegpt.proactive_act($1, 'undo')`, [card.id]);
    assert(await showing(), `undo after ${act}`);
  }
  await mustFail(`select horsegpt.proactive_act($1, 'delete')`, [card.id], /HG_BAD_VALUE/);
});
await check("when the reason is gone the card goes, and a kind that is turned off stays off", async () => {
  const { a, h } = await setUp();
  const id = await care(h, a, "farrier", 3);
  assert((await look(a)).some((c) => c.slug === "care_due"), "no card");
  await db.query(`select horsegpt.proactive_mute('care_due', true)`);
  assert(!(await rows(`select * from horsegpt.proactive_cards()`)).some((c) => c.slug === "care_due"), "muted kind shows");
  assert((await rows(`select * from horsegpt.proactive_kinds() where muted`)).length === 1, "not listed as off");
  await db.query(`select horsegpt.proactive_mute('care_due', false)`);
  await asOwner();
  await db.query(`update horsegpt.care_records set next_due_on = current_date + 300 where id = $1`, [id]);
  assert(!(await look(a)).some((c) => c.slug === "care_due"), "it stayed after the date moved");
});
await check("the switch stops them, and signed-out people get nothing", async () => {
  const { a, h } = await setUp();
  await care(h, a, "farrier", 3);
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'proactive_cards'`);
  assert((await look(a)).length === 0, "cards with the switch off");
  await as("anon", null);
  await mustFail(`select * from horsegpt.proactive_cards()`, [], /permission denied/);
});
await finish();
