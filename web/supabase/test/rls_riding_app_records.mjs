// The riding app: who can see and change rides, tracks, places, straps, heart rate, lists, choices and plans.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_riding_app_records.mjs
import { readdirSync, readFileSync } from "node:fs";
import { check, db, finish, mustFail, asOwner } from "./harness/rls-harness.mjs";
import { admin, assert } from "./harness/profiles_social-helpers.mjs";
import { LINE, addRow, cnt, horse, me, one, people, ride, setting } from "./harness/riding-helpers.mjs";

const DENIED = /row-level security|permission denied/;

await check("a ride's row stays with the rider and the horse's people, whatever it is opened to; only me means only me", async () => {
  const { rider, stranger } = await people();
  const h = await horse(stranger);
  await asOwner();
  const open = await ride(rider, "public");
  await me(stranger);
  assert(await cnt("training_logs", "id = $1", [open]) === 0, "a public ride's notes and route row leaked");
  await asOwner();
  const mine = (await one("insert into horsegpt.training_logs (rider_id, animal_id, kind, minutes, visibility) values ($1, $2, 'ride', 10, 'private') returning id", [rider, h])).id;
  const team = (await one("insert into horsegpt.training_logs (rider_id, animal_id, kind, minutes, visibility) values ($1, $2, 'ride', 10, 'team') returning id", [rider, h])).id;
  await me(stranger);
  assert(await cnt("training_logs", "id = $1", [mine]) === 0, "the horse's owner sees an Only me ride");
  assert(await cnt("training_logs", "id = $1", [team]) === 1, "the horse's owner can't see a ride shared with the horse's people");
});

await check("tracks, places, markers and choices: mine only, and never saved as someone else", async () => {
  const { rider, stranger } = await people();
  const theirs = await horse(stranger);
  await me(rider);
  await addRow("ride_tracks", { started_at: new Date(), route: LINE });
  const place = await addRow("ride_places", { name: "Home arena", lat: 40, lng: -100 });
  await addRow("ride_markers", { place_id: place, seq: 1, name: "First", lat: 40, lng: -100 });
  await addRow("ride_prefs", { zone_lat: 40, zone_lng: -100, zone_m: 200 });
  await mustFail("insert into horsegpt.ride_tracks (started_at, route, animal_id) values (now(), $1, $2)", [LINE, theirs], DENIED);
  await mustFail("insert into horsegpt.ride_prefs (user_id, zone_lat) values ($1, 40)", [stranger], /row-level security|check constraint|duplicate/);
  await me(stranger);
  for (const t of ["ride_tracks", "ride_places", "ride_markers", "ride_prefs"]) {
    assert(await cnt(t) === 0, `${t} leaked`);
    assert((await db.query(`delete from horsegpt.${t}`)).rowCount === 0, `${t} deleted by a stranger`);
  }
  await mustFail("insert into horsegpt.ride_markers (place_id, seq, name, lat, lng) values ($1, 2, 'Mine', 40, -100)", [place], DENIED);
  await mustFail("insert into horsegpt.ride_places (user_id, name, lat, lng) values ($1, 'Fake', 40, -100)", [rider], DENIED);
});

await check("runs, heart rate, straps and tags: only on my own rides; the horse's owner reads the heart rate", async () => {
  const { rider, stranger } = await people();
  const h = await horse(stranger);
  await asOwner();
  const log = (await one("insert into horsegpt.training_logs (rider_id, animal_id, kind, minutes, visibility) values ($1, $2, 'ride', 10, 'team') returning id", [rider, h])).id;
  const alone = await ride(rider, "public");
  for (const l of [log, alone]) {
    await addRow("ride_heart", { log_id: l, source: "strap", avg_bpm: 90, max_bpm: 150, samples: JSON.stringify([[1, 90]]) });
    await addRow("ride_runs", { log_id: l, from_ms: 1, to_ms: 2, seconds: 15, path: "[]" });
  }
  await addRow("ride_devices", { kind: "tag", label: "Halter tag", device_ref: "tag-1", last_lat: 40, last_lng: -100 });
  await mustFail("insert into horsegpt.ride_devices (kind, label, device_ref, animal_id) values ('tag', 'x', 'y', $1)", [h], DENIED);
  await me(stranger);
  assert(await cnt("ride_heart") === 1, "the horse's owner should see one heart record, the one on their horse");
  assert(await cnt("ride_runs") === 1, "a run on a public ride leaked its path");
  assert(await cnt("ride_devices") === 0, "someone else's tag leaked");
  await mustFail("insert into horsegpt.ride_heart (log_id, source, avg_bpm, max_bpm, samples) values ($1, 'file', 80, 90, '[]')", [alone], DENIED);
  await mustFail("insert into horsegpt.ride_runs (log_id, from_ms, to_ms, seconds, path) values ($1, 5, 6, 15, '[]')", [log], DENIED);
});

await check("lists: built-in rows are Admin's; mine are mine; shared ones show, blocked ones don't; the limit holds", async () => {
  const { rider, stranger, blocked } = await people();
  await asOwner();
  const boss = await admin();
  const add = (label, open) => db.query("insert into horsegpt.ride_lists (user_id, list, key, label, is_public) values (auth.uid(), 'exercise', $1, $1, $2)", [label, open]);
  await me(rider);
  await add("hill_work", true); await add("secret_work", false);
  await mustFail("insert into horsegpt.ride_lists (user_id, list, key, label) values (null, 'exercise', 'fake', 'Fake')", [], DENIED);
  await mustFail("insert into horsegpt.ride_lists (user_id, list, key, label) values (auth.uid(), 'badge', 'my_badge', 'Mine')", [], DENIED);
  assert((await db.query("update horsegpt.ride_lists set label = 'x' where user_id is null")).rowCount === 0, "a member changed a built-in row");
  await mustFail("select horsegpt.ride_list_save('badge', 'x_x', 'X', '{}', 0, true)", [], /HG_ADMIN/);
  await me(stranger);
  assert(await cnt("ride_lists", "user_id = $1", [rider]) === 1, "a shared entry should show, a private one should not");
  await me(blocked);
  assert(await cnt("ride_lists", "user_id = $1", [rider]) === 0, "a blocked member sees the entries");
  await me(boss);
  await db.query("select horsegpt.ride_list_save('badge', 'long_haul', 'Long haul', '{\"at\": 5}', 1, false)");
  await me(stranger);
  assert(await cnt("ride_lists", "key = 'long_haul'") === 0, "an entry Admin switched off still shows");
  await setting("ride_lists_per_member", 10);
  await me(stranger);
  await db.query("insert into horsegpt.ride_lists (user_id, list, key, label) select auth.uid(), 'drill', 'drill_' || n, 'D' from generate_series(1, 10) n");
  await mustFail("insert into horsegpt.ride_lists (user_id, list, key, label) values (auth.uid(), 'drill', 'one_more', 'D')", [], /HG_LIST_LIMIT/);
});

await check("plans: shared ones can be copied without the owner's horse; check-ins stay with the plan; badges only come from my own rides", async () => {
  const { rider, stranger, blocked } = await people();
  const [theirs, mine] = [await horse(rider), await horse(stranger)];
  await me(rider);
  const items = JSON.stringify([{ day: 0, exercise: "walk", minutes: 20 }]);
  const plan = await addRow("training_plans", { title: "Legging up", weeks: 2, items, animal_id: theirs });
  await addRow("plan_checkins", { plan_id: plan, week: 1, item: 0, status: "done" });
  await me(stranger);
  await mustFail("select horsegpt.plan_copy($1, null)", [plan], /HG_NOT_FOUND/);
  assert(await cnt("plan_checkins") === 0, "check-ins leaked");
  await mustFail("insert into horsegpt.plan_checkins (plan_id, week, item) values ($1, 1, 0)", [plan], DENIED);
  await me(rider);
  await db.query("update horsegpt.training_plans set is_public = true where id = $1", [plan]);
  await me(blocked);
  await mustFail("select horsegpt.plan_copy($1, null)", [plan], /HG_NOT_FOUND/);
  assert((await db.query("select * from horsegpt.public_plan_list(null)")).rowCount === 0, "a blocked member sees the shared plan");
  await me(stranger);
  assert(await cnt("training_plans", "id = $1", [plan]) === 0, "sharing a plan opened its row, horse and all");
  await mustFail("select horsegpt.plan_copy($1, $2)", [plan, theirs], /HG_|row-level|horse/);
  const copy = (await one("select horsegpt.plan_copy($1, $2) id", [plan, mine])).id;
  const got = await one("select user_id, animal_id, copied_from, is_public from horsegpt.training_plans where id = $1", [copy]);
  assert(got.user_id === stranger && got.animal_id === mine && got.copied_from === plan && got.is_public === false, "the copy isn't mine alone");
  await mustFail("insert into horsegpt.ride_awards (badge) values ('first_ride')", [], DENIED);
  const before = (await db.query("select * from horsegpt.ride_badge_board()")).rows.filter((b) => b.earned_at);
  assert(before.length === 0, "badges with no rides");
  await ride(stranger, "private");
  const after = (await db.query("select * from horsegpt.ride_badge_board()")).rows.filter((b) => b.earned_at);
  assert(after.length > 0 && after.every((b) => b.is_new), "a first ride earns its badge");
  assert((await db.query("select * from horsegpt.ride_badge_board()")).rows.every((b) => !b.is_new), "a badge is new only once");
});

await check("a ride saved where nobody asked who sees it: Only me is kept, any other choice stays with the horse's people, and a video reaches its coach", async () => {
  const { rider } = await people();
  await me(rider);
  const save = async (over = {}) => (await one("select visibility from horsegpt.training_logs where id = $1", [await addRow("training_logs", { kind: "ride", minutes: 10, source: "import", ...over })])).visibility;
  assert(await save() === null, "a ride got a choice nobody made");
  const mine = await addRow("ride_prefs", { visibility: "public" });
  assert(await save() === null, "a file's ride went out to everyone");
  await db.query("update horsegpt.ride_prefs set visibility = 'private' where id = $1", [mine]);
  assert(await save() === "private", "Only me wasn't kept");
  assert(await save({ visibility: "team" }) === "team", "a choice made on the screen was changed");
  assert(await save({ video_path: `user/${rider}/coaching/a.mp4` }) === null, "a video was closed to its coach");
});

await check("two copies of a horse put together: its long tracks, straps and live links go along, and come back when it is taken apart", async () => {
  const { rider } = await people();
  const [kept, copy] = [await horse(rider), await horse(rider)];
  await addRow("ride_tracks", { started_at: new Date(), route: LINE, animal_id: copy });
  await addRow("ride_devices", { kind: "tag", label: "Halter tag", device_ref: "tag-9", animal_id: copy });
  await db.query("select horsegpt.live_link_start($1)", [copy]);
  const homes = ["ride_tracks", "ride_devices", "ride_live_links"];
  const { r } = await one("select horsegpt.horse_merge($1, $2) r", [kept, copy]);
  for (const t of homes) assert(await cnt(t, "animal_id = $1", [kept]) === 1, `${t} stayed behind`);
  await db.query("select horsegpt.horse_unmerge($1)", [r.id]);
  for (const t of homes) assert(await cnt(t, "animal_id = $1", [copy]) === 1, `${t} didn't come back`);
});

await check("download my data: every riding table is in it, with the member's own rows only, no live link key, and long lines kept short", async () => {
  await asOwner();
  const { prosrc } = await one("select prosrc from pg_proc where oid = 'horsegpt.riding_my_data()'::regprocedure");
  const dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => /_horsegpt_riding_/.test(f)).flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/^create table horsegpt\.(\w+)/gm)].map((m) => m[1]));
  assert(tables.length >= 17, `only ${tables.length} tables looked at`);
  const left = tables.filter((t) => !new RegExp(`horsegpt\\.${t} x`).test(prosrc));
  assert(left.length === 0, `not in the download: ${left.join(", ")}`);
  const { rider, stranger } = await people();
  const long = { type: "LineString", coordinates: Array.from({ length: 6000 }, (_, i) => [-100, 40 + i / 1e5, 1000 * i]) };
  const id = await ride(rider, "private", { what: "Pattern 4", route: long });
  await addRow("ride_tracks", { started_at: new Date(), route: long });
  await addRow("rider_goals", { kind: "custom", title: "Ride three times" });
  await addRow("ride_prefs", { zone_lat: 40, zone_lng: -100, zone_m: 200 });
  await db.query("select horsegpt.live_link_start()");
  const mine = async () => (await one("select horsegpt.my_data_export() x")).x;
  const x = await mine();
  assert(x.rides.length === 1 && x.rides[0].id === id && x.rides[0].notes === "private words" && x.rides[0].has_line === true && !("route" in x.rides[0]), "the ride is wrong");
  const line = x.day_tracks[0].route;
  assert(line.points === 6000 && line.coordinates.length <= 201 && line.coordinates.at(-1)[2] === 5999000, "a long line wasn't shortened, or lost its end");
  assert(x.riding_goals.length === 1 && x.ride_settings[0].zone_m === 200, "a goal or setting is missing");
  assert(x.live_links.length === 1 && !("token" in x.live_links[0]), "the key of a live link is in the download");
  assert("horses" in x && "posts" in x && "result_marks" in x, "what the download had before is gone");
  await me(stranger);
  const other = await mine();
  for (const k of ["rides", "day_tracks", "riding_goals", "ride_settings", "live_links"]) assert(other[k].length === 0, `a stranger's download has ${k}`);
});

await check("download my data: a run saved in Tools and the member's units are in it, for them alone, and nobody can ask for the riding part by itself", async () => {
  const { rider, stranger } = await people();
  await me(rider);
  const before = (await one("select horsegpt.my_data_export() x")).x;
  assert(before.units_choice === null && before.measures_and_home_barn === null, "units before any were picked");
  const run = await addRow("training_logs", { kind: "run", source: "timer", run_time_ms: 17456 });
  await db.query(`select horsegpt.settings_set('{"units":"metric"}'::jsonb)`);
  await db.query("insert into horsegpt.member_settings (weight_unit, barn_label, barn_lat, barn_lon) values ('kg', 'Home barn', 40, -100)");
  const x = (await one("select horsegpt.my_data_export() x")).x;
  assert(x.rides.length === 1 && x.rides[0].id === run && x.rides[0].kind === "run" && x.rides[0].run_time_ms === 17456, "the saved run is missing");
  assert(x.units_choice === "metric" && x.measures_and_home_barn.weight_unit === "kg" && x.measures_and_home_barn.barn_label === "Home barn", "the units are missing");
  assert("stall_cards" in x && "horses" in x && "posts" in x, "another app's part is gone");
  await mustFail("select horsegpt.riding_my_data()", [], DENIED);
  await me(stranger);
  const other = (await one("select horsegpt.my_data_export() x")).x;
  assert(other.rides.length === 0 && other.units_choice === null && other.measures_and_home_barn === null, "a stranger's download has the member's run or units");
});

await check("download my data: many long rides still fit in the 8 seconds a member's question gets", async () => {
  const { rider } = await people();
  await asOwner();
  const line = `(select jsonb_build_object('type', 'LineString', 'coordinates', jsonb_agg(jsonb_build_array(-100 + i / 1e5, 40 + i / 1e5, 1000 * i))) from generate_series(1, $3::int) i)`;
  await db.query(`insert into horsegpt.ride_tracks (user_id, started_at, route) select $1, now() - make_interval(days => g), ${line} from generate_series(1, $2::int) g`, [rider, 30, 6000]);
  await db.query(`insert into horsegpt.ride_tracks (user_id, started_at, route) select $1, now() - make_interval(days => 40 + g), ${line} from generate_series(1, $2::int) g`, [rider, 3, 12000]);
  await db.query(`insert into horsegpt.training_logs (rider_id, kind, on_date, route) select $1, 'ride', current_date - g, ${line} from generate_series(1, $2::int) g`, [rider, 30, 6000]);
  await me(rider);
  await db.query("set local statement_timeout = '8s'");
  const { x } = await one("select horsegpt.my_data_export() x");
  await db.query("set local statement_timeout = 0");
  assert(x.day_tracks.length === 33 && x.rides.length === 30, "a track or a ride is missing");
  assert(x.day_tracks.every((t) => t.route.coordinates.length <= 201 && t.route.coordinates.at(-1)[2] === 1000 * t.route.points), "a long line wasn't shortened, or lost its end");
  await asOwner();
  for (const odd of [null, {}, { coordinates: null }, { coordinates: "x" }, { coordinates: [] }]) {
    const { s } = await one("select horsegpt._line_short($1::jsonb) s", [odd && JSON.stringify(odd)]);
    assert(s.points === 0 && s.coordinates.length === 0, `an odd line broke it: ${JSON.stringify(odd)}`);
  }
});

await finish();
