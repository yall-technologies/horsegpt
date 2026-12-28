// Tools, Riding, Breeding and Stallions, Cattle and Stock, and Video together (20261226239000): one merge takes what all of them keep on a horse, one download holds
// all five, and a filmed run keeps its film.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_group6_joined.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { YEAR, enter, horse as named, person, rows, same, stallion, val } from "./harness/breeding-helpers.mjs";
import { file, horse, save, sees, setAudience, shareHorse } from "./harness/video_ai-helpers.mjs";

const HOMES = ["stall_cards", "ride_tracks", "ride_devices", "ride_live_links", "brandbook_marks", "brand_inspection_animals", "video_runs", "video_clips"];
const LINE = JSON.stringify({ type: "LineString", coordinates: [[-100, 40, 1000], [-100.001, 40, 2000]] });
const me = (who) => as("authenticated", who);

await check("every kind of line a merge moves has a place of its own, and a way to move", async () => {
  await asOwner();
  const lines = await val("select prosrc from pg_proc where oid = 'horsegpt.horse_merge_lines(uuid)'::regprocedure");
  const moves = await val("select prosrc from pg_proc where oid = 'horsegpt.horse_merge_move(text, uuid, uuid, uuid)'::regprocedure");
  const found = [...lines.matchAll(/select (\d+), '([\w.]+)'/g)].map((m) => [Number(m[1]), m[2]]);
  same(new Set(found.map(([n]) => n)).size, found.length, "a place used twice");
  same(found.filter(([, home]) => !moves.includes(`when '${home}' then`)).map(([, home]) => home), [], "no way to move");
  same(found.filter(([, home]) => HOMES.includes(home)), [[57, HOMES[0]], [58, HOMES[1]], [59, HOMES[2]], [60, HOMES[3]], [61, HOMES[4]], [62, HOMES[5]], [65, HOMES[6]], [66, HOMES[7]]], "the five apps' places");
});

await check("one merge takes along what all the apps keep on the copy, and taking it apart brings every line back", async () => {
  const owner = await person();
  const [kept, copy] = [await horse(owner), await horse(owner)];
  await me(owner);
  await db.query("insert into horsegpt.stall_cards (animal_id, notes) values ($1, 'No penicillin')", [copy]);
  await db.query("insert into horsegpt.ride_tracks (started_at, route, animal_id) values (now(), $1, $2)", [LINE, copy]);
  await db.query("insert into horsegpt.ride_devices (kind, label, device_ref, animal_id) values ('tag', 'Sample tag', 'tag-6', $1)", [copy]);
  await db.query("select horsegpt.live_link_start($1)", [copy]);
  const brand = await val("select horsegpt.brand_save(null, $1)", [{ brand_label: "Bar S", animal_id: copy }]);
  await db.query("select horsegpt.brand_inspection_save(null, $1, '{}', $2)", [{ inspected_on: "2026-12-01", brand_id: brand }, [copy]]);
  await save(owner, { animal: copy, audience: "team" });
  await asOwner();
  await db.query("insert into horsegpt.video_event_sources (event_name, stream_url) values ('Sample Show', 'https://example.test/s')");
  await db.query(`insert into horsegpt.video_clips (source_id, draw_no, start_s, end_s, claimed_by, claim_state, animal_id, claimed_at)
                  select id, 1, 1, 9, $1, 'claimed', $2, now() from horsegpt.video_event_sources where event_name = 'Sample Show'`, [owner, copy]);
  const on = async (h) => { await asOwner(); return (await rows("select place, home, line from horsegpt.horse_merge_lines($1) order by place, line", [h])).filter((r) => HOMES.includes(r.home)); };
  const before = await on(copy);
  same(before.map((r) => r.home), HOMES, "on the copy");
  await me(owner);
  const merged = await val("select horsegpt.horse_merge($1, $2)", [kept, copy]);
  same([await on(kept), await on(copy)], [before, []], "after putting them together");
  await me(owner);
  await db.query("select horsegpt.horse_unmerge($1)", [merged.id]);
  same([await on(kept), await on(copy)], [[], before], "after taking them apart");
});

await check("a copy with a breeding season stays as it is, and nothing of the other apps moves", async () => {
  const owner = await person();
  const [kept, copy] = [await named(owner, "Sample Stud", "stallion"), await named(owner, "Sample Stud", "stallion")];
  await me(owner);
  await db.query("insert into horsegpt.stall_cards (animal_id, notes) values ($1, 'Kicks')", [copy]);
  await db.query("insert into horsegpt.stallion_seasons (animal_id, season_year) values ($1, $2)", [copy, YEAR]);
  await mustFail("select horsegpt.horse_merge($1, $2)", [kept, copy], /HG_/);
  same(await val("select animal_id from horsegpt.stall_cards where notes = 'Kicks'"), copy, "the stall card");
});

await check("the download has the parts of all five and of the apps before them, and nobody can ask for one part alone", async () => {
  const who = await person();
  await me(who);
  const x = await val("select horsegpt.my_data_export()");
  const parts = ["tools_my_data", "riding_my_data", "breeding_my_data", "stock_my_data", "video_my_data"];
  await asOwner();
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: who, role: "authenticated" })]);
  const seen = new Map();
  for (const f of parts) for (const key of Object.keys(await val(`select horsegpt.${f}()`))) {
    if (!(key in x)) throw new Error(`${key} of ${f} is missing`);
    if (seen.has(key)) throw new Error(`${key} is in ${seen.get(key)} and ${f}, so one hides the other`);
    seen.set(key, f);
  }
  await me(who);
  for (const key of ["health_links", "messages_sent", "stall_cards", "breedings", "stock", "filmed_runs"]) if (!(key in x)) throw new Error(`${key} is missing`);
  for (const f of parts) await mustFail(`select horsegpt.${f}()`, [], /permission denied/);
});

await check("a stallion's owner sees the name a member's setting gives when that member only tracks a breeding, and the full one once they asked", async () => {
  const [stud, her] = [await person(), await person()];
  const him = await stallion(stud);
  const mare = await named(her, "Sample Mare", "mare");
  await enter(stud);
  const [shown, full] = [await val("select horsegpt.display_name($1)", [her]), await val("select horsegpt.display_name_safe($1)", [her])];
  if (shown === full) throw new Error("the two names are the same, so this proves nothing");
  await enter(her);
  await db.query("insert into horsegpt.breedings (season_year, mare_animal_id, mare_name, stallion_animal_id, stallion_name, method) values ($1, $2, 'Sample Mare', $3, 'Sample Stud', 'fresh_cooled')", [YEAR, mare, him]);
  const said = async () => { await enter(stud); return (await val("select horsegpt.my_data_export()")).breedings.map((b) => b.written_by); };
  same(await said(), [shown], "tracked only");
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query("update horsegpt.breedings set asked_at = now() where mare_animal_id = $1", [mare]);
  await db.query("set local session_replication_role = origin");
  same(await said(), [full], "asked for");
});

await check("only its rider takes the video off a filmed run; on a plain ride the horse's owner still can", async () => {
  const [owner, rider] = [await person(), await person()];
  const animal = await horse(owner);
  await shareHorse(owner, animal, rider);
  const log = await save(rider, { animal, audience: "team" });
  const off = "update horsegpt.training_logs set video_path = null where id = $1";
  await me(owner);
  await mustFail(off, [log], /HG_NOT_YOURS/);
  const plain = await val("insert into horsegpt.training_logs (kind, animal_id, minutes, visibility, video_path) values ('ride', $1, 30, 'team', $2) returning id", [animal, `horse/${animal}/training/${randomUUID()}.mp4`]);
  same((await db.query(off, [plain])).rowCount, 1, "a plain ride");
  await me(rider);
  same((await db.query(off, [log])).rowCount, 1, "its rider");
});

await check("a run's picture opens only for people who may open the run, and a closed account's run opens for nobody else", async () => {
  const [rider, stranger] = [await person(), await person()];
  const poster = `${rider}/video/${randomUUID()}.jpg`;
  const log = await save(rider, { animal: await horse(rider), audience: "everyone", poster_path: poster });
  same([await sees(stranger, log), await file(stranger, poster)], [true, true], "open to everyone");
  await setAudience(rider, log, "only_me");
  same([await file(stranger, poster), await file(rider, poster)], [false, true], "only me");
  await setAudience(rider, log, "everyone");
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query("update horsegpt.accounts set status = 'closed' where user_id = $1", [rider]);
  await db.query("set local session_replication_role = origin");
  same([await sees(stranger, log), await file(stranger, poster)], [false, false], "after the account closed");
});

await finish();
