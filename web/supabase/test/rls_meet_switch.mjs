// Admin's switch for Meet holds in the database (migration 20261226151000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_meet_switch.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, one, cnt, eq, world } from "./harness/barn_care-helpers.mjs";

const meet = async (on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $1 where key = 'app_meet'`, [on]); };
const cards = () => cnt(`select count(*) n from horsegpt.meet_cards()`);
const matches = () => cnt(`select count(*) n from horsegpt.meet_matches()`);
const othersRead = (me) => cnt(`select count(*) n from horsegpt.meet_profiles where user_id <> $1`, [me]);

/** Two adults who matched while Meet was on, and a third who joined; then the switch goes off. */
async function matched() {
  const w = await world();
  const [a, b, c] = [w.S.id, w.O.id, w.C.id];
  await meet(true);
  for (const id of [a, b, c]) { await as("authenticated", id); await db.query(`select horsegpt.meet_set(true, 'Sample card', array['friends'], null, 'UT')`); }
  await as("authenticated", a);
  await db.query(`select horsegpt.meet_choose($1, 'interested')`, [b]);
  await as("authenticated", b);
  eq((await one(`select horsegpt.meet_choose($1, 'interested') s`, [a])).s, "match", "matched while on");
  await as("authenticated", a);
  eq([await cards(), await matches(), await othersRead(a)], [1, 1, 2], "all there while on");
  await meet(false);
  await as("authenticated", a);
  return { a, b, c };
}

await check("off: no joining, no cards, no matches, no choosing, no messages, and no reading the table", async () => {
  const { a, b, c } = await matched();
  eq([await cards(), await matches(), await othersRead(a)], [0, 0, 0], "nothing to browse");
  await mustFail(`select horsegpt.meet_set(true, 'back again')`, [], /HG_MEET_OFF/);
  await mustFail(`select horsegpt.meet_choose($1, 'interested')`, [c], /HG_MEET_OFF/);
  await mustFail(`select horsegpt.meet_message($1)`, [b], /HG_NOT_MATCHED/);
  eq((await one(`select horsegpt.meet_is_match($1) m`, [b])).m, false, "says who matched");
});

await check("off: a person with a match can still report, block, leave and delete their own card", async () => {
  const { a, b } = await matched();
  eq((await one(`select status from horsegpt.meet_status()`)).status, "on", "they can tell they are still in");
  eq(await cnt(`select count(*) n from horsegpt.meet_profiles where user_id = $1`, [a]), 1, "own card");
  await db.query(`select horsegpt.report_item('meet_profile', $1, 'fake')`, [b]);
  await db.query(`select horsegpt.report_item('member', $1, 'harassment')`, [b]); // the way Messages reports
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [b]);
  eq((await one(`select horsegpt.meet_set(false) s`)).s, "off", "leave");
  eq((await one(`select status from horsegpt.meet_status()`)).status, "off", "left");
  eq((await db.query(`delete from horsegpt.meet_choices where chooser = $1`, [a])).rowCount, 1, "own choices deleted");
  eq((await db.query(`delete from horsegpt.meet_profiles where user_id = $1`, [a])).rowCount, 1, "own card deleted");
});

await check("off: writing the table straight can't turn a card on either, new or old; turning it off can", async () => {
  const { a, b } = await matched();
  await db.query(`update horsegpt.meet_profiles set about = 'still mine' where user_id = $1`, [a]);
  await db.query(`update horsegpt.meet_profiles set is_on = false where user_id = $1`, [a]);
  await mustFail(`update horsegpt.meet_profiles set is_on = true where user_id = $1`, [a], /HG_MEET_OFF/);
  await db.query(`delete from horsegpt.meet_profiles where user_id = $1`, [a]);
  await mustFail(`insert into horsegpt.meet_profiles (is_on) values (true)`, [], /HG_MEET_OFF/);
  await mustFail(`insert into horsegpt.meet_choices (chooser, target, choice) values ($1, $2, 'interested')`, [a, b], /permission denied/);
});

await check("off: staff can still hide a reported card, and still see it", async () => {
  const { a, b, c } = await matched();
  await db.query(`select horsegpt.report_item('meet_profile', $1, 'fake')`, [b]);
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [c]);
  await as("authenticated", c);
  eq(await othersRead(c), 2, "staff read");
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_hide', 'on', true)`);
  await db.query(`update horsegpt.meet_profiles set hidden_at = now(), hidden_by = $1 where user_id = $2`, [c, b]);
  eq(await cnt(`select count(*) n from horsegpt.meet_profiles where user_id = $1 and hidden_at is not null`, [b]), 1, "hidden");
});

await check("off: nobody can find out if another member is on Meet, except two who already matched", async () => {
  const { a, b, c } = await matched();
  const sees = async (id) => (await one(`select horsegpt.meet_visible($1) v`, [id])).v;
  eq([await sees(b), await sees(c)], [true, false], "match, then someone else");
  await mustFail(`select horsegpt.report_item('meet_profile', $1, 'fake')`, [c], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.report_item('member', $1, 'fake')`, [c]);
  await as("authenticated", c);
  eq([await sees(a), await sees(b)], [false, false], "someone who matched nobody");
});

await check("off: signed-out visitors get nothing", async () => {
  await matched();
  await as("anon", null);
  for (const q of ["select * from horsegpt.meet_cards()", "select * from horsegpt.meet_matches()", "select * from horsegpt.meet_profiles"]) await mustFail(q, [], /permission denied/);
});

await check("on again: everything is as it was", async () => {
  const { a, b } = await matched();
  await meet(true);
  await as("authenticated", a);
  eq([await cards(), await matches(), await othersRead(a)], [1, 1, 2], "back");
  eq(typeof (await one(`select horsegpt.meet_message($1) t`, [b])).t, "string", "message");
});

await finish();
