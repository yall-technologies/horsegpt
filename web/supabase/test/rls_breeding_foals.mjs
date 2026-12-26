// Foal watch and its alarm, the address for a foaling alarm, and a horse's offspring page: only the team hears and answers, and each page is arranged by the horse's own side.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_breeding_foals.mjs
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { YEAR, befriend, booked, booking, enter, horse, parentOf, person, rows, said, same, setting, stallion, teen, val } from "./harness/breeding-helpers.mjs";
import { write } from "./harness/social-helpers.mjs";

const ADD = "select horsegpt.foal_watch_add($1, $2)";
const RAISE = "select horsegpt.foal_alarm_raise($1, $2)";
const LIST = "select name, state from horsegpt.offspring_list($1)";
const CHOOSE = "select horsegpt.offspring_choose($1, $2, $3, $4)";
const told = async (who, kind) => { await asOwner(); return rows("select title, body from horsegpt.notifications where user_id = $1 and kind = $2", [who, kind]); };
const call = async (token, alarm) => { await asOwner(); await db.query("set local role service_role"); return val("select horsegpt.foal_device_call($1, $2)", [token, alarm]); };
async function watched() {
  const b = await booked();
  await enter(b.mareOwner);
  await db.query("update horsegpt.breedings set status = 'in_foal', bred_dates = array[current_date - 338] where id = $1", [b.id]);
  return b;
}

await check("the team: only the mare's side adds people, only people who follow each other, and a stranger sees none of it", async () => {
  const { stud, mareOwner, id } = await watched(); const [friend, stranger] = [await person(), await person()];
  await enter(mareOwner); same(await said(ADD, [id, friend]), "HG_NOT_CONNECTED", "a stranger to her");
  await befriend(mareOwner, friend);
  await enter(mareOwner); same(await said(ADD, [id, friend]), "worked", "a friend");
  await enter(friend);
  same([await said(ADD, [id, stranger]), await val("select level from horsegpt.my_foal_watches()"), await val("select mare_animal_id from horsegpt.my_foal_watches()")], ["HG_NOT_FOUND", 1, null], "a helper");
  same([(await rows("select 1 from horsegpt.breedings where id = $1", [id])).length, await said("select horsegpt.foal_device($1)", [id])], [0, "HG_NOT_FOUND"], "a helper sees the watch, not her papers or the device's code");
  for (const who of [stud, stranger]) {
    await enter(who);
    same([(await rows("select 1 from horsegpt.my_foal_watches($1)", [id])).length, (await rows("select 1 from horsegpt.foal_watch_people")).length, await said(RAISE, [id, null])], [0, 0, "HG_NOT_FOUND"], "not on the watch");
  }
  await enter(friend); same(await said("select horsegpt.foal_watch_remove($1, $2)", [id, friend]), "worked", "a helper leaves");
  same(await val("select horsegpt.foal_watch_level($1)", [id]), 0, "gone");
});

await check("an alarm tells everyone once, the first to answer has it, and the end tells everyone", async () => {
  const { mareOwner, id } = await watched(); const [a, b] = [await person(), await person()];
  for (const x of [a, b]) { await befriend(mareOwner, x); await enter(mareOwner); await db.query(ADD, [id, x]); }
  await enter(a); const alarm = await val(RAISE, [id, "Water broke"]);
  await enter(mareOwner); same(await val(RAISE, [id, "Again"]), alarm, "one alarm at a time");
  for (const who of [mareOwner, b]) same((await told(who, "foal_alarm")).map((n) => n.body), ["Water broke"], "told once");
  await enter(b); await db.query("select horsegpt.foal_alarm_take($1)", [alarm]);
  await enter(mareOwner); await db.query("select horsegpt.foal_alarm_take($1)", [alarm]);
  await asOwner(); same(await val("select taken_by from horsegpt.foal_alarms where id = $1", [alarm]), b, "the first has it");
  await enter(await person()); same([await said("select horsegpt.foal_alarm_end($1, 'foaled')", [alarm]), (await rows("select 1 from horsegpt.foal_alarms")).length], ["HG_NOT_FOUND", 0], "a stranger ends it");
  await enter(b); same([await said("update horsegpt.foal_alarms set ended_at = now()"), await said("select horsegpt.foal_alarm_end($1, 'false_alarm')", [alarm])], ["refused", "worked"], "ended");
  same((await told(mareOwner, "foal_alarm_over")).length, 1, "told it's over");
  await setting("foal_alarms_on", false);
  await enter(b); same(await said(RAISE, [id, null]), "HG_OFF", "switched off");
});

await check("naming somebody's mare in a breeding gives no watch, no names and no way to alarm her owner", async () => {
  const [stud, victim, helper] = [await person(), await person(), await person()]; const him = await stallion(stud); const mare = await horse(victim, "Sample Willow Fern", "mare");
  await befriend(stud, helper); await enter(stud);
  const TYPE = "insert into horsegpt.breedings (season_year, mare_animal_id, mare_name, stallion_animal_id, status) values ($1, $2, 'Typed', $3, 'in_foal') returning id";
  const id = await val(TYPE, [YEAR, mare, him]);
  same([await val("select horsegpt.foal_watch_level($1)", [id]), (await rows("select 1 from horsegpt.my_foal_watches($1)", [id])).length, await said(RAISE, [id, "Any words"]), await said(ADD, [id, helper]), await said("select horsegpt.foal_device($1, true)", [id])],
    [0, 0, "HG_NOT_FOUND", "HG_NOT_FOUND", "HG_NOT_FOUND"], "who typed it");
  await enter(victim); same(await val("select horsegpt.foal_watch_level($1)", [id]), 2, "her owner runs it");
  const own = await (async () => { await enter(stud); return val(TYPE, [YEAR, null, him]); })();
  await enter(stud); same([await val("select horsegpt.foal_watch_level($1)", [own]), await said(ADD, [own, helper])], [2, "worked"], "a mare that is only a typed name is his to watch");
  same((await told(victim, "foal_alarm")).length, 0, "she heard nothing");
});

await check("a block ends the watch both ways, and a blocked teammate never reaches the one who blocked them", async () => {
  const { mareOwner, id } = await watched(); const [a, b] = [await person(), await person()];
  for (const x of [a, b]) { await befriend(mareOwner, x); await enter(mareOwner); await db.query(ADD, [id, x]); }
  await enter(b); await db.query("insert into horsegpt.blocks (blocked) values ($1)", [a]);
  await enter(a); await db.query(RAISE, [id, "Words from a"]);
  same([(await told(b, "foal_alarm")).length, (await told(mareOwner, "foal_alarm")).length], [0, 1], "b blocked a, her owner did not");
  await enter(b); same([await rows("select alarm_id is not null as ringing, alarm_note, alarm_by from horsegpt.my_foal_watches()"), (await rows("select 1 from horsegpt.foal_alarms")).length], [[{ ringing: true, alarm_note: null, alarm_by: null }], 0], "b sees it ring, not a's words");
  await enter(mareOwner); await db.query("insert into horsegpt.blocks (blocked) values ($1)", [a]);
  same(await rows("select jsonb_array_length(team) as team from horsegpt.my_foal_watches()"), [{ team: 1 }], "a leaves the list");
  await enter(a); same([await val("select horsegpt.foal_watch_level($1)", [id]), await said(RAISE, [id, "Again"]), (await rows("select 1 from horsegpt.foal_watch_people")).length], [0, "HG_NOT_FOUND", 0], "a lost the watch");
});

await check("a teen on the team hears the alarm, never an adult's words unless the youth rule allows them", async () => {
  const { mareOwner, id } = await watched(); const [girl, friend] = [await teen(), await person()];
  await befriend(mareOwner, girl); await befriend(mareOwner, friend);
  await enter(mareOwner); same(await said(ADD, [id, girl]), "HG_YOUTH", "no parent linked");
  await parentOf(girl);
  await enter(mareOwner); await db.query(ADD, [id, girl]); await db.query(ADD, [id, friend]);
  await enter(friend); await db.query(RAISE, [id, "Private words"]);
  same((await told(girl, "foal_alarm")).map((n) => n.body), ["Someone is calling for help."], "his words left out: they aren't connected");
});

await check("a foaling device: its code works for the server only, a new code ends the old one, and chatter never blocks an alarm", async () => {
  const { mareOwner, stud, id } = await watched();
  const NEW = "select token from horsegpt.foal_device($1, true)";
  await enter(stud); same(await said(NEW, [id]), "HG_NOT_FOUND", "the stallion's side");
  await enter(mareOwner);
  const old = await val(NEW, [id]); const token = await val(NEW, [id]);
  same([await said("select horsegpt.foal_device_call($1, true)", [token]), await said("select * from horsegpt_lockbox.foal_devices")], ["refused", "refused"], "a member");
  await as("anon"); same(await said("select horsegpt.foal_device_call($1, true)", [token]), "refused", "signed out");
  same([await call(old, false), await call("not-a-real-code-at-all", true)], [false, false], "old and made-up codes");
  await setting("foal_sensor_calls_per_hour", 10);
  const chatter = []; for (let i = 0; i < 11; i++) chatter.push(await call(token, false));
  same([chatter.filter(Boolean).length, await call(token, true)], [10, true], "past its limit, and the alarm still gets through");
  same((await told(mareOwner, "foal_alarm")).map((n) => n.body), ["Her alarm went off."], "the owner is told");
  await enter(mareOwner); same(await val("select device_quiet from horsegpt.my_foal_watches($1)", [id]), false, "heard just now");
  await db.query("select horsegpt.foal_device($1, false, false)", [id]);
  same(await call(token, true), false, "turned off");
});

await check("after somebody ends an alarm a device stays quiet for a few minutes, and a person can still ring", async () => {
  const { mareOwner, id } = await watched(); await enter(mareOwner);
  const token = await val("select token from horsegpt.foal_device($1, true)", [id]);
  await call(token, true); await enter(mareOwner); await db.query("select horsegpt.foal_alarm_end((select alarm_id from horsegpt.my_foal_watches($1)), 'false_alarm')", [id]);
  same([await call(token, true), (await told(mareOwner, "foal_alarm")).length], [true, 1], "it keeps calling");
  await enter(mareOwner); const mine = await val(RAISE, [id, null]); await db.query("select horsegpt.foal_alarm_end($1, 'still_watching')", [mine]);
  await asOwner(); await db.query("update horsegpt.foal_alarms set ended_at = now() - interval '6 minutes' where breeding_id = $1", [id]);
  same([await call(token, true), (await told(mareOwner, "foal_alarm")).length], [true, 2], "after the quiet time it rings");
});

await check("offspring: tied foals show, a named one is a suggestion for his side only, and hidden ones leave the page", async () => {
  const [stud, breeder, looker] = [await person(), await person(), await person()]; const him = await stallion(stud);
  const [tied, named, secret] = [await horse(breeder, "Sample First Foal", "filly"), await horse(breeder, "Sample Second Foal", "colt"), await horse(breeder, "Sample Private Foal", "colt", "private")];
  await enter(breeder);
  await db.query("update horsegpt.animals set sire = 'Sample Oak Reign' where id = $1", [named]);
  await asOwner();
  for (const foal of [tied, secret]) await db.query("insert into horsegpt.animal_parentage (animal_id, side, parent_animal_id, created_by) values ($1, 'sire', $2, $3)", [foal, him, breeder]);
  await enter(looker); same(await rows(LIST, [him]), [{ name: "Sample First Foal", state: "shown" }], "a member");
  same([await said(CHOOSE, [him, tied, null, "hidden"]), (await rows("select 1 from horsegpt.offspring_choices")).length], ["HG_NOT_FOUND", 0], "a member can't arrange it");
  await enter(stud);
  same((await rows(LIST, [him])).map((r) => r.state).sort(), ["shown", "suggested"], "his side");
  same(await said(CHOOSE, [him, secret, null, "shown"]), "HG_NOT_FOUND", "a private foal");
  await db.query(CHOOSE, [him, named, null, "shown"]); await db.query(CHOOSE, [him, tied, null, "hidden"]);
  await enter(looker); same((await rows(LIST, [him])).map((r) => r.name), ["Sample Second Foal"], "after his choices");
});

await check("the wall: his rule for tags decides, his side can hide a post, and a post its writer closed never shows", async () => {
  const [stud, fan, looker] = [await person(), await person(), await person()]; const him = await stallion(stud);
  const wall = async (who, held = false) => { await enter(who); return (await rows("select w ->> 'id' as id, w ->> 'wall_state' as state from horsegpt.offspring_wall($1, null, 10, $2) w", [him, held])).map((r) => [r.id, r.state]); };
  const [open, closed] = [await write(fan), await write(fan, { audience: "only_me" })];
  await asOwner(); for (const p of [open, closed]) await db.query("insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'animal', $2)", [p, him]);
  same(await wall(looker), [[open, "shown"]], "anyone may tag");
  await enter(stud); await db.query("update horsegpt.stallion_details set offspring_tag_rule = 'approve' where animal_id = $1", [him]);
  same([await wall(looker), await wall(looker, true), await wall(stud, true)], [[], [], [[open, "waiting"]]], "waits for his side");
  await db.query(CHOOSE, [him, null, open, "shown"]); same(await wall(looker), [[open, "shown"]], "let on");
  await enter(stud); await db.query(CHOOSE, [him, null, open, "hidden"]); same(await wall(looker), [], "taken off");
});

await check("incentive deadlines reach his side only, with the foals each one is for", async () => {
  const [stud, looker] = [await person(), await person()]; const him = await stallion(stud, { details: "incentives = '{Sample Futurity Fund}'" });
  const foal = await horse(stud, "Sample First Foal", "filly");
  await asOwner();
  await db.query("update horsegpt.animals set foal_year = $2 where id = $1", [foal, YEAR]);
  await db.query("insert into horsegpt.animal_parentage (animal_id, side, parent_animal_id, created_by) values ($1, 'sire', $2, $3)", [foal, him, stud]);
  const program = await val("insert into horsegpt.programs (name) values ('Sample Futurity Fund') returning id");
  await db.query("insert into horsegpt.program_deadlines (program_id, label, due_on, applies_year) values ($1, 'Foal payment', current_date + 10, $2)", [program, YEAR]);
  await enter(stud); same((await rows("select label, foals -> 0 ->> 'name' as foal from horsegpt.offspring_deadlines()")), [{ label: "Foal payment", foal: "Sample First Foal" }], "his side");
  await enter(looker); same((await rows("select 1 from horsegpt.offspring_deadlines($1)", [him])).length, 0, "anyone else");
});

await check("the directory shows this season's fee and places, and leaves out private horses and people who blocked you", async () => {
  const [stud, looker] = [await person(), await person()]; const him = await stallion(stud, { places: 3 }); const FIND = "select places_left, fee_cents::int as fee, season_open from horsegpt.stallion_finder('Sample Oak Reign') where animal_id = $1";
  await enter(looker); same(await rows(FIND, [him]), [{ places_left: 3, fee: 150000, season_open: true }], "listed");
  await enter(stud); await db.query("update horsegpt.animals set visibility = 'private' where id = $1", [him]);
  await enter(looker); same((await rows(FIND, [him])).length, 0, "private");
  await as("anon"); same(await said(FIND, [him]), "refused", "signed out");
});

await check("removing an account takes its bookings and signed papers with it, and never gets stuck on them", async () => {
  const { stud, mareOwner, id } = await booked();
  await enter(stud); const contract = await val("select horsegpt.breeding_contract_send($1, 'The made-up words of a sample breeding contract, long enough.', 'Sample Signer')", [id]);
  await enter(mareOwner); await db.query("select horsegpt.breeding_contract_sign($1, 'Sample Signer')", [contract]);
  await db.query("select horsegpt.semen_order_ask($1, 'frozen', 1, current_date + 2, 'Sample Clinic', '1 Made Up Road, Sampleton')", [id]);
  await db.query("select horsegpt.foal_alarm_raise($1)", [id]); await db.query("select * from horsegpt.foal_device($1, true)", [id]);
  // Saved for real first: a row made and removed inside one transaction is checked more strictly than a member's ever is.
  await asOwner(); await db.query("commit"); await db.query("begin");
  same([await said("delete from auth.users where id = $1", [mareOwner]), (await booking(id)) ?? null], ["worked", null], "the mare's side");
  same(await said("delete from auth.users where id = $1", [stud]), "worked", "the stallion's side");
  await db.query("commit");
});

await finish();
