// Barn manager, part 4: prices, chores a person may not see, staff held to certain horses, what a split takes along, and limits on asking.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_app_4.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, one, world } from "./harness/barn_care-helpers.mjs";
import { AT, add, call, chore, ranch } from "./harness/barn-app-helpers.mjs";

const pair = (a, b) => { const [animal_a, animal_b] = [a, b].sort(); return { animal_a, animal_b }; };
const memberSet = (w, who, set) => call(w.O, `select horsegpt.barn_member_update((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2), ${set})`, [w.barn, who.id]);
const admin = async (sql, params = []) => { await db.query("reset role"); return (await db.query(sql, params)).rows; };
const setting = (key, n) => admin("update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1", [key, n]);
const service = async (sql, params = []) => { await as("service_role", null); return (await db.query(sql, params)).rows[0]; };

// ---- money
await check("staff without money access can't put a price on a chore, change one, move it, or take it off", async () => {
  const w = await ranch();
  const id = await chore(w.S, w), priced = await chore(w.O, w, { title: "Extra ride" }, { client_user_id: w.C.id, charge_cents: 900 }), other = await chore(w.S, w);
  await as("authenticated", w.S.id);
  const NO = /a price needs money access/;
  await mustFail("insert into horsegpt.chore_details (barn_id, event_id, client_user_id, charge_cents) values ($1, $2, $3, 900000)", [w.barn, id, w.C.id], NO);
  await mustFail("insert into horsegpt.chore_details (barn_id, event_id, client_user_id) values ($1, $2, $3)", [w.barn, id, w.C.id], NO);
  await mustFail("insert into horsegpt.chore_details (barn_id, event_id, charge_cents) values ($1, $2, 5) on conflict (event_id) do update set charge_cents = 5", [w.barn, priced], NO);
  for (const set of ["charge_cents = 900000", "charge_cents = null", "client_user_id = null", `event_id = '${other}'`]) await mustFail(`update horsegpt.chore_details set ${set} where event_id = $1`, [priced], NO);
  await mustFail("delete from horsegpt.chore_details where event_id = $1", [priced], NO);
  await call(w.S, "select horsegpt.chore_report($1, $2)", [id, AT]);
  eq((await call(w.O, "select 1 from horsegpt.barn_charges")).length, 0, "nothing to bill from a chore nobody priced");
});
await check("staff without money access still change the rest of a priced chore, and it bills the price that was set", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, {}, { client_user_id: w.C.id, charge_cents: 900 });
  await call(w.S, "insert into horsegpt.chore_details (barn_id, event_id, count_total) values ($1, $2, 12) on conflict (event_id) do update set barn_id = excluded.barn_id, event_id = excluded.event_id, count_total = excluded.count_total returning id", [w.barn, id]);
  await call(w.S, "select horsegpt.chore_report($1, $2)", [id, AT]);
  eq((await call(w.O, "select cents::int c from horsegpt.barn_charges")).map((r) => r.c), [900], "the charge");
  await call(w.S, "delete from horsegpt.calendar_events where id = $1", [id]);
  eq(await cnt("select count(*) n from horsegpt.chore_details where event_id = $1", [id]), 0, "the details go with the chore");
});
await check("only money access reads a chore's price; a boarder reads the price of their own request", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, {}, { client_user_id: w.C.id, charge_cents: 900 });
  const r = (await call(w.C, "select horsegpt.boarder_ask($1, 'bath', $2) r", [w.barn, w.rio]))[0].r;
  await call(w.O, "select horsegpt.boarder_answer($1, 'yes', 'UTC', 2500)", [r]);
  const prices = async (who) => (await call(who, "select kind, cents::int c from horsegpt.barn_prices($1) order by kind, cents", [w.barn])).map((x) => `${x.kind} ${x.c}`);
  eq(await prices(w.O), ["chore 900", "chore 2500", "request 2500"], "the owner"); eq(await prices(w.C), ["request 2500"], "the boarder");
  for (const who of [w.S, w.N, w.X]) eq(await prices(who), [], "nobody else");
  await as("authenticated", w.S.id);
  for (const q of ["charge_cents from horsegpt.chore_details", "client_user_id from horsegpt.chore_details", "price_cents from horsegpt.boarder_requests"]) await mustFail(`select ${q}`, [], /permission denied/);
  eq((await call(w.S, "select points from horsegpt.chore_details where event_id = $1", [id])).length, 1, "the rest of it");
  await call(w.O, "update horsegpt.chore_details set charge_cents = 1100, client_user_id = $2 where event_id = $1 returning id", [id, w.C.id]);
  eq(await prices(w.O), ["chore 1100", "chore 2500", "request 2500"], "after the owner changed it");
  await memberSet(w, w.S, "p_can_see_money => true");
  eq((await prices(w.S)).length, 3, "once they have money access");
});

// ---- health and hidden chores
await check("a chore somebody can't see on the calendar can't be found, read, taken or have details added", async () => {
  const w = await ranch();
  const shot = await chore(w.O, w, { title: "Vaccine booster", animal_id: w.dash, area_code: "vaccines", notes: "private note" }, { needs_photo: false });
  const mine = await chore(w.O, w, { title: "Vaccine secret", visibility: "private" });
  await call(w.S, "select horsegpt.chore_report($1, $2, 'doing', null, null, 'sore neck')", [shot, AT]);
  const found = async (who) => (await call(who, "select id from horsegpt.barn_find($1, 'vaccine') where kind = 'chore'", [w.barn])).map((r) => r.id);
  eq(await found(w.S), [shot], "staff with health access"); eq(await found(w.N), [], "staff without it");
  for (const t of ["chore_details", "chore_reports"]) eq((await call(w.N, `select 1 from horsegpt.${t}`)).length, 0, `${t} for staff without health access`);
  for (const id of [shot, mine]) {
    await as("authenticated", w.N.id);
    await mustFail("select horsegpt.barn_take($1)", [id], /HG_NOT_FOUND/);
    await mustFail("insert into horsegpt.chore_details (barn_id, event_id) values ($1, $2)", [w.barn, id], /row-level security/);
    await mustFail("select horsegpt.chore_report($1, $2)", [id, AT], /HG_NOT_FOUND/);
  }
  await call(w.S, "select horsegpt.barn_take($1)", [shot]);
  await call(w.O, "update horsegpt.calendar_events set assignees = array[$2::uuid] where id = $1", [shot, w.N.id]);
  eq(await found(w.N), [shot], "somebody the barn put on it"); await call(w.N, "select horsegpt.barn_take($1, false)", [shot]);
  eq(await found(w.N), [], "after giving it back");
});

// ---- staff held to certain horses
await check("staff held to certain horses read and change the care sheets, jobs, ticks and pairs of those only", async () => {
  const w = await ranch();
  await memberSet(w, w.S, `p_all_horses => false, p_horse_ids => array['${w.dash}'::uuid]`);
  const job = {};
  for (const [name, animal_id] of [["dash", w.dash], ["rio", w.rio]]) {
    await add(w.O, "barn_horse_cards", { barn_id: w.barn, animal_id, handling: "Kicks" });
    job[name] = await add(w.O, "barn_horse_jobs", { barn_id: w.barn, animal_id, duty_key: "ride" });
    await add(w.O, "barn_job_ticks", { barn_id: w.barn, job_id: job[name], on_date: "2026-12-26", note: "Went well" });
  }
  await add(w.O, "barn_keep_apart", { barn_id: w.barn, ...pair(w.dash, w.rio), reason: "Kicks" });
  for (const [t, some, all] of [["barn_horse_cards", 1, 2], ["barn_horse_jobs", 1, 2], ["barn_job_ticks", 1, 2], ["barn_keep_apart", 0, 1]]) {
    eq((await call(w.S, `select 1 from horsegpt.${t}`)).length, some, `${t} for held staff`); eq((await call(w.N, `select 1 from horsegpt.${t}`)).length, all, `${t} for the rest of the team`);
  }
  await as("authenticated", w.S.id);
  eq((await db.query("update horsegpt.barn_horse_cards set handling = 'Kind'")).rowCount, 1, "cards changed");
  eq((await db.query("delete from horsegpt.barn_keep_apart")).rowCount, 0, "pairs removed");
  const RLS = /row-level security/;
  await mustFail("insert into horsegpt.barn_horse_jobs (barn_id, animal_id) values ($1, $2)", [w.barn, w.rio], RLS);
  await mustFail("update horsegpt.barn_horse_jobs set animal_id = $1", [w.rio], RLS);
  await mustFail("insert into horsegpt.barn_job_ticks (barn_id, job_id, on_date) values ($1, $2, '2026-12-27')", [w.barn, job.rio], RLS);
  await add(w.S, "barn_job_ticks", { barn_id: w.barn, job_id: job.dash, on_date: "2026-12-27" });
});
await check("only somebody who may see every horse pairs a TV, and holding them to certain horses later stops it", async () => {
  const w = await ranch(), held = `p_all_horses => false, p_horse_ids => array['${w.dash}'::uuid]`;
  const tv = (await service("select horsegpt.barn_screen_start('1.2.3.4') r")).r, read = async () => (await service("select horsegpt.barn_screen_read($1, '2026-12-26') r", [tv.secret])).r.state;
  await memberSet(w, w.S, held);
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.barn_screen_pair($1, $2)", [w.barn, tv.code], /shows every horse/);
  await memberSet(w, w.S, "p_all_horses => true");
  await call(w.S, "select horsegpt.barn_screen_pair($1, $2)", [w.barn, tv.code]); eq(await read(), "on", "paired");
  await memberSet(w, w.S, held); eq(await read(), "gone", "after they were held to one horse");
});

// ---- splitting a ranch
await check("a split takes a horse out of the old ranch fully, home page included, and brings its care sheet, jobs and pairs", async () => {
  const w = await ranch();
  const own = async (name) => { const id = await add(w.O, "animals", { name, farm_id: w.barn, visibility: "private" }); return id; };
  const [goes, goesToo, stays] = [await own("Sample Kestrel"), await own("Sample Wren"), await own("Sample Flint")];
  const far = await add(w.O, "barn_places", { barn_id: w.barn, kind: "pasture", name: "Far pasture", site_id: w.far });
  for (const animal_id of [goes, goesToo]) await add(w.O, "place_assignments", { barn_id: w.barn, place_id: far, animal_id, starts_on: "2026-01-01" });
  await add(w.O, "place_assignments", { barn_id: w.barn, place_id: w.stall, animal_id: goes, starts_on: "2026-01-01" });
  await add(w.O, "barn_horse_cards", { barn_id: w.barn, animal_id: goes, handling: "Kicks" }); await add(w.O, "barn_horse_cards", { barn_id: w.barn, animal_id: stays, handling: "Bites" });
  const job = await add(w.O, "barn_horse_jobs", { barn_id: w.barn, animal_id: goes, duty_key: "ride", user_id: w.S.id });
  await add(w.O, "barn_job_ticks", { barn_id: w.barn, job_id: job, on_date: "2026-12-26" });
  await add(w.O, "barn_keep_apart", { barn_id: w.barn, ...pair(goes, goesToo), reason: "Kicks" }); await add(w.O, "barn_keep_apart", { barn_id: w.barn, ...pair(goes, stays) });
  await add(w.O, "turnout_groups", { barn_id: w.barn, name: "Morning", animal_ids: [goes, stays] });
  const n = (await call(w.O, "select horsegpt.barn_split_do($1, 'North Draw', $2) n", [w.barn, [w.far]]))[0].n;
  eq((await call(w.O, "select horsegpt.animal_in_barn($1, $2) old, horsegpt.animal_in_barn($1, $3) new", [goes, w.barn, n]))[0], { old: false, new: true }, "the horse that went");
  eq((await call(w.O, "select horsegpt.animal_in_barn($1, $2) old, horsegpt.animal_in_barn($1, $3) new", [stays, w.barn, n]))[0], { old: true, new: false }, "the horse that stayed");
  const at = async (t, barn) => (await call(w.O, `select 1 from horsegpt.${t} where barn_id = $1`, [barn])).length;
  for (const [t, there, here] of [["barn_horse_cards", 1, 1], ["barn_horse_jobs", 1, 0], ["barn_job_ticks", 1, 0], ["barn_keep_apart", 1, 1]]) eq([await at(t, n), await at(t, w.barn)], [there, here], t);
  eq((await call(w.O, "select handling from horsegpt.barn_horse_cards where barn_id = $1", [n]))[0].handling, "Kicks", "the care sheet at the new ranch");
  eq((await call(w.O, "select animal_ids from horsegpt.turnout_groups where barn_id = $1", [w.barn]))[0].animal_ids, [stays], "the group that stayed");
  eq((await call(w.O, "select 1 from horsegpt.place_assignments where barn_id = $1 and animal_id = $2 and ends_on is null", [w.barn, goes])).length, 0, "its stall at the old ranch");
  await call(w.O, "select horsegpt.barn_member_remove((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2))", [n, w.S.id]);
  eq((await call(w.S, "select horsegpt.can_see_horse($1) a, horsegpt.can_see_horse($2) b", [goes, stays]))[0], { a: false, b: true }, "somebody left on the old team only");
});

// ---- asking, trying and adding, each with a limit
await check("somebody who left the team, or has a block with the owner, comes back only by an invite link", async () => {
  const w = await ranch(), put = "select horsegpt.barn_member_add($1, $2, 'staff')", NO = /Send them an invite link/;
  await call(w.S, "select horsegpt.barn_member_remove((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2))", [w.barn, w.S.id]);
  await admin("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [w.X.id, w.O.id]);
  for (const [who, whom] of [[w.O, w.S], [w.M, w.S], [w.M, w.X]]) { await as("authenticated", who.id); await mustFail(put, [w.barn, whom.id], NO); }
  await call(w.M, put, [w.barn, w.V.id]);
});
await check("trying PINs pauses after five, saved or not, and never pauses the tablet", async () => {
  const w = await ranch(), save = async (who, pin) => (await call(who, "select horsegpt.barn_pin_save($1, $2) r", [w.barn, pin]))[0].r;
  await save(w.S, "2468");
  const got = []; for (const pin of ["1111", "2468", "2222", "2468", "3333", "2468"]) got.push(await save(w.N, pin));
  eq(got, ["saved", "other", "saved", "other", "saved", "paused"], "six tries");
  eq(await save(w.S, "1357"), "saved", "a teammate is not held up");
  eq((await call(w.M, "select horsegpt.barn_kiosk_clock($1, '1357') r", [w.barn]))[0].r.state, "in", "the tablet");
});
await check("one connection can't take every waiting TV code", async () => {
  await db.query("reset role");
  await db.query("update horsegpt.feature_flags set enabled = true where key = 'app_barn_manager'");
  await setting("barn_screens_per_visitor", 2);
  const start = (from) => service("select horsegpt.barn_screen_start($1) r", [from]);
  await start("9.9.9.9"); await start("9.9.9.9");
  await as("service_role", null);
  await mustFail("select horsegpt.barn_screen_start('9.9.9.9')", [], /HG_BUSY/);
  eq((await start("8.8.8.8")).r.code.length, 6, "somebody else");
});
await check("after a no, a ranch can't ask to link again for a while, clear the no, or send a second notice", async () => {
  const w = await ranch(), z = await world(), ask = "select horsegpt.barn_link_ask($1, $2) s";
  await admin("update horsegpt.profiles set visibility = 'members', audience = 'members' where id = $1", [z.barn]);
  const told = async () => Number((await admin("select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'ranch_link'", [z.O.id]))[0].n);
  await call(w.O, ask, [w.barn, z.barn]); await call(w.O, "delete from horsegpt.barn_links where barn_id = $1", [w.barn]); await call(w.O, ask, [w.barn, z.barn]);
  eq(await told(), 1, "asked, taken back, asked again");
  const id = (await call(z.O, "select link_id from horsegpt.barn_linked($1) where can_answer", [z.barn]))[0].link_id;
  await call(z.O, "select horsegpt.barn_link_answer($1, false)", [id]);
  await as("authenticated", w.O.id);
  await mustFail(ask, [w.barn, z.barn], /HG_WAIT/);
  eq((await db.query("delete from horsegpt.barn_links where id = $1", [id])).rowCount, 0, "clearing the no");
  await admin("update horsegpt.barn_links set answered_at = now() - interval '31 days' where id = $1", [id]);
  await admin("update horsegpt.notifications set created_at = now() - interval '31 days' where kind = 'ranch_link'");
  eq((await call(w.O, ask, [w.barn, z.barn]))[0].s, "asked", "a month later"); eq(await told(), 2, "and one more notice");
});
await check("a boarder can send so many requests a day and no more", async () => {
  const w = await ranch(), ask = "select horsegpt.boarder_ask($1, 'bath', $2)";
  await setting("barn_asks_a_day", 3);
  for (let i = 0; i < 3; i++) await call(w.C, ask, [w.barn, w.rio]);
  await mustFail(ask, [w.barn, w.rio], /HG_ENOUGH/);
  await call(w.S, "select horsegpt.boarder_ask($1, 'bath')", [w.barn]);
});
await check("a kid chore gives its points once, and can only be started on a day it falls on", async () => {
  const w = await ranch(), id = await chore(w.O, w, {}, { for_kids: true, points: 5 });
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.chore_report($1, '2030-01-01T00:00:00Z', 'doing')", [id], /HG_NO_SUCH_DATE/);
  for (const who of [w.S, w.N, w.M, w.S]) await call(who, "select horsegpt.chore_report($1, $2)", [id, AT]);
  eq((await call(w.O, "select sum(points)::int p from horsegpt.barn_kid_scores($1)", [w.barn]))[0].p, 5, "points in all");
  await call(w.O, "select horsegpt.chore_reopen($1, $2)", [id, AT]); await call(w.N, "select horsegpt.chore_report($1, $2)", [id, AT]);
  eq((await one("select points from horsegpt.chore_reports where event_id = $1", [id])).points, 5, "after it was put back");
});
await finish();
