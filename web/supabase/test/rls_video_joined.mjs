// Where the video app meets the ride log, horse merges and a member's download (migration 20261226235900).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_video_joined.mjs
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { admin, assert, linkParent, one, count } from "./harness/profiles_social-helpers.mjs";
import { coach, grown, horse, minor, save, setAudience, shareHorse } from "./harness/video_ai-helpers.mjs";

const HOMES = ["video_runs", "video_clips"];
const me = (who) => as("authenticated", who);
const list = async (sql, p = []) => (await db.query(sql, p)).rows;
const filmed = async (who, logs) => { await me(who); return (await list(`select horsegpt.video_logs_filmed($1) id`, [logs])).map((r) => r.id).sort(); };
const openCard = async (who, log) => { await me(who); return (await list(`select id from horsegpt.ride_open_card($1)`, [log])).length === 1; };
const inFeed = async (who, log) => { await me(who); return (await list(`select id from horsegpt.ride_feed(false, 100) where id = $1`, [log])).length === 1; };
const hide = async (log, down = true) => { await asOwner(); await db.query(`update horsegpt.video_runs set hidden_at = case when $2 then now() end where log_id = $1`, [log, down]); };
const plain = async (who, animal, visibility = "team") => { await me(who); return (await one(`insert into horsegpt.training_logs (kind, animal_id, minutes, visibility) values ('ride', $1, 30, $2) returning id`, [animal, visibility])).id; };
/** Opens the ride line of a run the way a rider can, so only the run's own audience is left to close it. */
const shareLine = async (who, log) => { await me(who); await db.query(`update horsegpt.training_logs set visibility = 'members', distance_m = 5000, minutes = 20 where id = $1`, [log]); };
/** A horse, its owner, and a rider it is shared with. */
async function barn() {
  await asOwner();
  const [owner, rider, stranger] = [await grown(), await grown(), await grown()];
  const animal = await horse(owner);
  await shareHorse(owner, animal, rider);
  return { owner, rider, stranger, animal };
}

await check("a filmed run's ride line can't be moved to another horse by somebody who may edit the horse; its rider can, and other rides move as before", async () => {
  const { owner, rider, animal } = await barn();
  const [theirs, mine] = [await horse(owner, "Sample Other"), await horse(rider, "Sample Own")];
  const log = await save(rider, { animal, audience: "team" });
  const move = `update horsegpt.training_logs set animal_id = $2 where id = $1`;
  await me(owner);
  await mustFail(move, [log, theirs], /HG_NOT_YOURS/);
  await mustFail(move, [log, null], /HG_NOT_YOURS|row-level security/);
  assert((await db.query(`update horsegpt.training_logs set how_it_went = 4, animal_id = animal_id where id = $1`, [log])).rowCount === 1, "the rest of the line can't be changed");
  const other = await plain(rider, animal);
  await me(owner);
  assert((await db.query(move, [other, theirs])).rowCount === 1, "a ride that isn't filmed doesn't move any more");
  await me(rider);
  assert((await db.query(move, [log, mine])).rowCount === 1, "the rider can't move their own run");
});

await check("a filmed run keeps its rider's own video, a plain ride also takes one from the horse's care files, and no address steps up a folder", async () => {
  const { owner, rider, stranger, animal } = await barn();
  const log = await save(rider, { animal, audience: "team" });
  const film = `update horsegpt.training_logs set video_path = $2 where id = $1`;
  await me(owner);
  await mustFail(film, [log, `${owner}/video/${randomUUID()}.mp4`], /HG_NOT_YOUR_VIDEO/);
  await me(rider);
  assert((await db.query(film, [log, `${rider}/video/${randomUUID()}.mp4`])).rowCount === 1, "the rider can't put in their own video");
  await mustFail(film, [log, `horse/${animal}/training/${randomUUID()}.mp4`], /HG_NOT_YOUR_VIDEO/);
  await me(owner);
  const ride = await plain(owner, animal);
  assert((await db.query(film, [ride, `horse/${animal}/training/${randomUUID()}.mp4`])).rowCount === 1, "a plain ride doesn't take the horse's own video");
  await mustFail(film, [ride, `${stranger}/video/${randomUUID()}.mp4`], /HG_NOT_YOURS/);
  await asOwner();
  await mustFail(`update horsegpt.video_runs set poster_path = $2 where log_id = $1`, [log, `${rider}/../${stranger}/a.jpg`], /video_runs_plain_path/);
});

await check("putting two copies of a horse together takes another rider's filmed run and a clip along, and taking it apart puts them back", async () => {
  await asOwner();
  const [owner, rider] = [await grown(), await grown()];
  const [kept, copy] = [await horse(owner), await horse(owner)];
  await shareHorse(owner, copy, rider);
  const log = await save(rider, { animal: copy, audience: "team" });
  // A copy that is still shared can't be put together, so its owner ends the share first. The rider's run stays on it.
  await asOwner();
  await db.query(`delete from horsegpt.horse_shares where animal_id = $1`, [copy]);
  await db.query(`insert into horsegpt.video_event_sources (event_name, stream_url) values ('Sample Show', 'https://example.test/s')`);
  await db.query(`insert into horsegpt.video_clips (source_id, draw_no, start_s, end_s, claimed_by, claim_state, animal_id, claimed_at)
                  select id, 1, 1, 9, $1, 'claimed', $2, now() from horsegpt.video_event_sources where event_name = 'Sample Show'`, [owner, copy]);
  const at = async (a) => { await asOwner(); return [
    await count(`select count(*) n from horsegpt.training_logs where id = $1 and animal_id = $2`, [log, a]),
    await count(`select count(*) n from horsegpt.video_runs where log_id = $1 and animal_id = $2`, [log, a]),
    await count(`select count(*) n from horsegpt.video_clips where animal_id = $1`, [a])].join(); };
  assert((await at(copy)) === "1,1,1", "they start on the copy");
  await me(owner);
  const { r } = await one(`select horsegpt.horse_merge($1, $2) r`, [kept, copy]);
  assert((await at(kept)) === "1,1,1" && (await at(copy)) === "0,0,0", `not all of it moved: ${await at(kept)}`);
  await me(owner);
  await db.query(`select horsegpt.horse_unmerge($1)`, [r.id]);
  assert((await at(copy)) === "1,1,1" && (await at(kept)) === "0,0,0", "not all of it went back");
});

await check("the ride card, the list of shared rides and the route board follow the run's own audience and a take-down", async () => {
  const { owner, rider, stranger, animal } = await barn();
  const log = await save(rider, { animal, audience: "everyone" });
  await shareLine(rider, log);
  await asOwner();
  const route = (await one(`insert into horsegpt.ride_routes (user_id, name, line, distance_m, start_lat, start_lng, visibility) values ($1, 'Sample loop', '{"type":"LineString","coordinates":[[-100,40,0],[-100.01,40,1]]}', 5000, 40, -100, 'members') returning id`, [rider])).id;
  await db.query(`update horsegpt.training_logs set route_id = $2 where id = $1`, [log, route]);
  const onBoard = async (who) => { await me(who); return (await list(`select 1 from horsegpt.ride_route_board($1)`, [route])).length === 1; };
  const seen = async (who) => [await openCard(who, log), await inFeed(who, log), await onBoard(who)].map(Number).join("");
  assert((await seen(stranger)) === "111", `open to everyone: ${await seen(stranger)}`);
  await setAudience(rider, log, "team");
  assert((await seen(stranger)) === "000", `the horse's team only: ${await seen(stranger)}`);
  assert((await seen(owner)) === "111", `the owner is on the team: ${await seen(owner)}`);
  await setAudience(rider, log, "only_me");
  assert((await seen(stranger)) + (await seen(owner)) === "000000", "only me");
  assert(await openCard(rider, log), "the rider keeps it");
  await setAudience(rider, log, "everyone");
  await hide(log);
  assert((await seen(stranger)) + (await seen(owner)) === "000000", "taken down by staff");
  await hide(log, false);
  assert((await seen(stranger)) === "111", "back again");
});

await check("a run its rider keeps to themselves, or that staff took down, doesn't count on a challenge; a shared one does", async () => {
  const { rider, animal } = await barn();
  const log = await save(rider, { animal, audience: "everyone" });
  await shareLine(rider, log);
  await asOwner();
  const id = (await one(`insert into horsegpt.ride_challenges (user_id, title, measure, target, starts_on, ends_on, visibility) values ($1, 'Sample month', 'rides', 5, current_date - 3, current_date + 3, 'members') returning id`, [rider])).id;
  await db.query(`insert into horsegpt.ride_challenge_people (user_id, challenge_id) values ($1, $2) on conflict do nothing`, [rider, id]);
  const rides = async () => { await me(rider); return (await one(`select rides from horsegpt.ride_challenge_board($1)`, [id])).rides; };
  assert((await rides()) === 1, "a shared run counts");
  await setAudience(rider, log, "only_me");
  assert((await rides()) === 0, "only me doesn't");
  await setAudience(rider, log, "everyone");
  await hide(log);
  assert((await rides()) === 0, "taken down doesn't");
});

await check("whoever may open a filmed run is told it is one; nobody else is, and a ride without a run never counts as one", async () => {
  const { owner, rider, stranger, animal } = await barn();
  await asOwner();
  const [trainer, boss] = [await grown(), await admin()];
  const log = await save(rider, { animal, audience: "team" });
  const ride = await plain(rider, animal);
  await coach(rider, trainer, log);
  for (const who of [rider, owner, trainer, boss]) assert((await filmed(who, [log, ride])).join() === log, "somebody who may open the run isn't told");
  assert((await filmed(stranger, [log, ride])).length === 0, "a stranger is told");
  await setAudience(rider, log, "only_me");
  assert((await filmed(owner, [log])).length === 0 && (await filmed(rider, [log])).length === 1, "only me");
  await asOwner();
  const [parent, teen] = [await grown(), await minor(15)];
  await linkParent(parent, teen);
  const young = await save(teen, { audience: "only_me" });
  assert((await filmed(parent, [young])).length === 1, "the linked parent isn't told");
  await as("anon", null);
  await mustFail(`select horsegpt.video_logs_filmed($1)`, [[log]], /permission denied/);
});

await check("a member's download holds what the video app keeps about them, with nobody else's id, and a stranger's holds none of it", async () => {
  const { owner, rider, stranger, animal } = await barn();
  const log = await save(rider, { animal, audience: "everyone", marks: [{ part: "nose", spot: "start", at_ms: 1000, how: "hand" }] });
  await me(owner);
  await db.query(`insert into horsegpt.video_comments (training_log_id, body) values ($1, 'words of the owner')`, [log]);
  await db.query(`select horsegpt.video_run_report($1, 'other', 'a look please')`, [log]);
  const get = async (who) => { await me(who); return (await one(`select horsegpt.my_data_export() x`)).x; };
  const [mine, theirs, none] = [await get(rider), await get(owner), await get(stranger)];
  assert(mine.filmed_runs.length === 1 && mine.filmed_runs[0].crossings.length === 1, "the run or its crossing is missing");
  assert(mine.video_comments.length === 0 && mine.filmed_run_reports.length === 0, "somebody else's words or report are in it");
  assert(theirs.video_comments.length === 1 && theirs.filmed_run_reports.length === 1 && theirs.filmed_runs.length === 0, "the owner's own words or report are missing");
  const keys = ["filmed_runs", "filmed_run_changes", "filmed_run_ai_notes", "filmed_run_reports", "video_comments", "video_coaches", "video_clips_claimed", "photo_and_video_looks"];
  for (const k of keys) assert(Array.isArray(none[k]) && none[k].length === 0, `a stranger's download has ${k}`);
  const part = JSON.stringify(keys.map((k) => mine[k]));
  for (const id of [owner, stranger]) assert(!part.includes(id), "another member's id is in the download");
  await me(rider);
  await mustFail(`select horsegpt.video_my_data()`, [], /permission denied/);
});

await check("the join only adds: every line the apps before it had in the shared functions is still there, and the undo puts their text back", async () => {
  const read = (dir, start) => { const at = new URL(`../${dir}/`, import.meta.url); return readFileSync(new URL(readdirSync(at).find((f) => f.startsWith(start)), at), "utf8"); };
  const [before, sharing] = [read("migrations", "20261226209000"), read("migrations", "20261226215300")];
  const [now, undo] = [read("migrations", "20261226239000"), read("undo", "UNDO_20261226239000") + read("undo", "UNDO_20261226235900")];
  const body = (text, name) => { const i = text.toLowerCase().indexOf(`create or replace function horsegpt.${name}(`); assert(i >= 0, `${name} isn't there`); const mark = /as (\$\w*\$)/i.exec(text.slice(i))[1]; const a = text.indexOf(mark, i) + mark.length; return text.slice(a, text.indexOf(mark, a)); };
  for (const [name, from] of [["horse_merge_lines", before], ["horse_merge_move", before], ["horse_merge_busy", before], ["my_data_export", before], ["ride_open", sharing], ["ride_feed", sharing], ["ride_challenge_board", sharing], ["ride_route_board", sharing]]) {
    assert(body(undo, name) === body(from, name), `the undo changes ${name}`);
  }
  for (const name of ["horse_merge_lines", "horse_merge_move", "horse_merge_busy", "my_data_export"]) {
    // The last line of a list ends it; with more lines after it, only that ending moves on.
    const line = (l) => l.replace(/\) b\(home\) limit 1;$/, "").replace(/;$/, "");
    const kept = new Set(body(now, name).split("\n").map(line));
    const lost = body(before, name).split("\n").filter((l) => !kept.has(line(l)));
    assert(lost.length === 0, `${name} lost: ${lost[0]}`);
  }
  await asOwner();
  const { lines, move } = await one(`select pg_get_functiondef('horsegpt.horse_merge_lines(uuid)'::regprocedure) lines, pg_get_functiondef('horsegpt.horse_merge_move(text, uuid, uuid, uuid)'::regprocedure) move`);
  for (const home of HOMES) assert(lines.includes(`'${home}'`) && move.includes(`'${home}'`), `${home} is only in one half of a merge`);
  const places = [...lines.matchAll(/select (\d+), '/g)].map((m) => m[1]);
  assert(new Set(places).size === places.length, "two tables share a merge place");
});

await finish();
