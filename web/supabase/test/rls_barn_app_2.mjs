// Barn manager, part 2: adding people, codes, the clock, the shared tablet, swaps, the barn TV and kid chores.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_app_2.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, member, ok, one } from "./harness/barn_care-helpers.mjs";
import { AT, add, call, chore, ranch, setSwitch } from "./harness/barn-app-helpers.mjs";

const service = async (sql, p = []) => { await db.query("reset role"); await db.query("set local role service_role"); return one(sql, p); };

const outsider = async () => { await db.query("reset role"); return member(); };

await check("a manager adds a member by search; only the owner gives money access or adds a manager", async () => {
  const w = await ranch(), T = await outsider();
  await as("authenticated", w.M.id);
  await db.query("select horsegpt.barn_member_add($1, $2, 'staff', 'groom', true)", [w.barn, T.id]);
  eq((await call(T, "select my_role, can_edit from horsegpt.my_barns()"))[0], { my_role: "staff", can_edit: true }, "what they can do");
  await as("authenticated", w.M.id);
  await mustFail("select horsegpt.barn_member_add($1, $2, 'staff')", [w.barn, T.id], /HG_ON_TEAM/);
  await mustFail("select horsegpt.barn_member_add($1, $2, 'manager')", [w.barn, w.X.id], /HG_OWNER_ONLY/);
  await mustFail("select horsegpt.barn_member_add($1, $2, 'staff', null, false, false, true)", [w.barn, w.X.id], /HG_OWNER_ONLY/);
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.barn_member_add($1, $2, 'staff')", [w.barn, w.X.id], /HG_NOT_ALLOWED/);
});
await check("a teen the manager isn't connected to can't be added by search, and a blocked member can't either", async () => {
  const w = await ranch(), T = await outsider();
  await as("authenticated", T.id);
  await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [T.id, w.O.id]);
  await as("authenticated", w.O.id);
  await mustFail("select horsegpt.barn_member_add($1, $2, 'staff')", [w.barn, T.id], /HG_NOT_FOUND/);
  await db.query("reset role");
  await db.query("alter table horsegpt.accounts disable trigger user");
  await db.query("update horsegpt.accounts set is_18_plus = false, adult_on = current_date + 900 where user_id = $1", [w.X.id]);
  if (await one("select 1 from horsegpt.accounts where user_id = $1 and horsegpt.is_minor_account($1)", [w.X.id])) {
    await as("authenticated", w.O.id);
    await mustFail("select horsegpt.barn_member_add($1, $2, 'staff')", [w.barn, w.X.id], /HG_NOT_FOUND/);
  } else throw new Error("the test couldn't make a teen");
});
await check("adding by search stops when the switch is off", async () => {
  const w = await ranch();
  await setSwitch("barn_team_search", false);
  await as("authenticated", w.O.id);
  await mustFail("select horsegpt.barn_member_add($1, $2, 'staff')", [w.barn, w.X.id], /HG_OFF/);
});
await check("a gate code shows to the team, never to a boarder, and every look is written down", async () => {
  const w = await ranch();
  const pin = await add(w.O, "barn_pins", { barn_id: w.barn, name: "Front gate", kind_key: "gate" });
  await call(w.O, "select horsegpt.barn_code_set($1, '4821')", [pin]);
  eq((await call(w.S, "select horsegpt.barn_code_show($1) c", [pin]))[0].c, "4821", "the code");
  await as("authenticated", w.C.id);
  await mustFail("select horsegpt.barn_code_show($1)", [pin], /HG_NOT_ALLOWED/);
  eq((await call(w.M, "select user_id from horsegpt.barn_code_looks")).map((r) => r.user_id), [w.S.id], "who looked");
  eq((await call(w.S, "select 1 from horsegpt.barn_code_looks")).length, 0, "staff don't see the list");
});
await check("clocking in away from the barn asks why, then lets the worker in and tells the owner", async () => {
  const w = await ranch();
  await add(w.O, "barn_rules", { barn_id: w.barn, fence_on: true, fence_feet: 1000 });
  const go = async (...a) => (await call(w.S, "select horsegpt.barn_clock_in($1, 'Stalls', $2, $3, $4) r", [w.barn, ...a]))[0].r;
  eq((await go(33, -98, null)).ask, "away", "far away");
  eq((await go(null, null, null)).ask, "no_location", "no location");
  ok((await go(33, -98, "Hauling hay")).id, "a reason lets them in");
  await db.query("reset role");
  ok((await cnt("select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'clock_away'", [w.O.id])) === 1, "the owner is told");
});
await check("at the barn the clock asks nothing, and clocking in twice is refused", async () => {
  const w = await ranch();
  await add(w.O, "barn_rules", { barn_id: w.barn, fence_on: true });
  ok((await call(w.S, "select horsegpt.barn_clock_in($1, null, 32.2001, -98.2001) r", [w.barn]))[0].r.id, "in");
  await mustFail("select horsegpt.barn_clock_in($1)", [w.barn], /HG_ALREADY_IN/);
});
await check("the shared tablet clocks a worker in and out by PIN and pauses after five wrong ones", async () => {
  const w = await ranch();
  await call(w.S, "select horsegpt.barn_pin_save($1, '2468')", [w.barn]);
  await as("authenticated", w.N.id);
  await mustFail("select horsegpt.barn_pin_save($1, '2468')", [w.barn], /HG_PIN/);
  const tap = async (pin) => (await call(w.M, "select horsegpt.barn_kiosk_clock($1, $2) r", [w.barn, pin]))[0].r;
  eq((await tap("2468")).state, "in", "first tap"); eq((await tap("2468")).state, "out", "second tap");
  for (let i = 0; i < 5; i++) eq((await tap("1111")).state, "wrong", "a wrong PIN");
  eq((await tap("2468")).state, "paused", "after five");
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.barn_kiosk_clock($1, '2468')", [w.barn], /HG_NOT_ALLOWED/);
});
await check("anybody on the team takes a chore or an empty shift; nobody takes a shift somebody has, and a client takes nothing", async () => {
  const w = await ranch();
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.barn_member_update((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2), p_can_edit => false)", [w.barn, w.S.id]);
  const shift = await chore(w.O, w, { kind: "shift", title: "Shift", area_code: "staff", assignees: [] }), job = await chore(w.O, w);
  await as("authenticated", w.C.id);
  await mustFail("select horsegpt.barn_take($1)", [job], /HG_NOT_FOUND/);
  await call(w.S, "select horsegpt.barn_take($1), horsegpt.barn_take($2)", [shift, job]);
  await call(w.S, "select horsegpt.barn_take($1, false)", [job]);
  await mustFail("select horsegpt.barn_take($1, false)", [shift], /swap instead/);
  await as("authenticated", w.N.id);
  await mustFail("select horsegpt.barn_take($1)", [shift], /HG_TAKEN/);
  eq((await one("select array_agg(assignees::text order by kind) a from horsegpt.calendar_events where id = any ($1)", [[shift, job]])).a, ["{}", `{${w.S.id}}`], "who has them");
});
await check("a swap changes the shift only after a teammate takes it and a manager says yes", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, { kind: "shift", title: "Shift", area_code: "staff", ends_at: "2026-12-26T18:00:00Z", assignees: [w.S.id] });
  await as("authenticated", w.N.id);
  await mustFail("select horsegpt.shift_swap_ask($1, $2)", [id, AT], /HG_NOT_ALLOWED/);
  const swap = (await call(w.S, "select horsegpt.shift_swap_ask($1, $2) s", [id, AT]))[0].s;
  await call(w.N, "select horsegpt.shift_swap_answer($1, 'take')", [swap]);
  await mustFail("select horsegpt.shift_swap_answer($1, 'approve')", [swap], /HG_NOT_ALLOWED/);
  await call(w.M, "select horsegpt.shift_swap_answer($1, 'approve')", [swap]);
  eq((await one("select assignees from horsegpt.calendar_events where id = $1", [id])).assignees, [w.N.id], "who works it");
});
await check("swapping one date of a repeating shift leaves the other dates alone", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, { kind: "shift", title: "Shift", area_code: "staff", ends_at: "2026-12-26T18:00:00Z", assignees: [w.S.id], repeat_freq: "weekly" });
  const swap = (await call(w.S, "select horsegpt.shift_swap_ask($1, $2) s", [id, AT]))[0].s;
  await call(w.N, "select horsegpt.shift_swap_answer($1, 'take')", [swap]);
  await call(w.M, "select horsegpt.shift_swap_answer($1, 'approve')", [swap]);
  eq((await one("select assignees from horsegpt.calendar_events where id = $1", [id])).assignees, [w.S.id], "the series");
  eq(await cnt("select count(*) n from horsegpt.calendar_events where kind = 'shift' and starts_at = $1 and assignees = $2", [AT, [w.N.id]]), 1, "the one date");
});
await check("a TV shows nothing until its code is typed by the team, and stops when it is taken off or its person leaves", async () => {
  const w = await ranch();
  await as("anon", null);
  await mustFail("select horsegpt.barn_screen_start()", [], /permission denied/);
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.barn_screen_read('x', current_date)", [], /permission denied/);
  const tv = (await service("select horsegpt.barn_screen_start() r")).r;
  const read = async () => (await service("select horsegpt.barn_screen_read($1, '2026-12-26') r", [tv.secret])).r;
  eq((await read()).state, "waiting", "before"); eq((await service("select horsegpt.barn_screen_read('wrong', '2026-12-26') r")).r.state, "gone", "a wrong secret");
  await as("authenticated", w.X.id);
  await mustFail("select horsegpt.barn_screen_pair($1, $2)", [w.barn, tv.code], /HG_NOT_ALLOWED/);
  await call(w.S, "select horsegpt.barn_screen_pair($1, $2, 'Aisle')", [w.barn, tv.code]);
  const on = await read();
  eq([on.state, on.barn], ["on", "Cedar Draw"], "after");
  await call(w.O, "select horsegpt.barn_member_remove((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2))", [w.barn, w.S.id]);
  eq((await read()).state, "gone", "after its person left");
});
await check("a photo chore needs the photo, a kid chore gives its points once, and a stranger can't report it", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, { assignees: [w.C.id] }, { for_kids: true, points: 7, needs_photo: true });
  await as("authenticated", w.C.id);
  await mustFail("select horsegpt.chore_report($1, $2)", [id, AT], /HG_PHOTO/);
  await mustFail("select horsegpt.chore_report($1, $2, 'done', null, 'barn/00000000-0000-0000-0000-000000000000/a.jpg')", [id, AT], /HG_PHOTO/);
  for (let i = 0; i < 2; i++) await call(w.C, "select horsegpt.chore_report($1, $2, 'done', 3, $3)", [id, AT, `barn/${w.barn}/a.jpg`]);
  eq((await call(w.O, "select points::int p, done::int d from horsegpt.barn_kid_scores($1)", [w.barn]))[0], { p: 7, d: 1 }, "points");
  await as("authenticated", w.X.id);
  await mustFail("select horsegpt.chore_report($1, $2)", [id, AT], /HG_NOT_FOUND/);
  eq((await call(w.X, "select 1 from horsegpt.barn_kid_scores($1)", [w.barn])).length, 0, "a stranger sees no kid");
});
await finish();
