// The download and the horse merge read each app's part from horsegpt_lockbox.app_parts (20261226169980): a new app adds its own functions and rows,
// nobody but a database file can write the list, a part that breaks stops the whole merge, and the four shared functions still read the list.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_app_parts.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/profiles_social-helpers.mjs";

const all = async (sql, p = []) => (await db.query(sql, p)).rows;
const none = (what, list) => assert(list.length === 0, `${what}: ${list.join(", ")}`);
const SHARED = { export: "my_data_export", horse_lines: "horse_merge_lines", horse_move: "horse_merge_move", horse_busy: "horse_merge_busy" };
const MERGE = `select horsegpt.horse_merge($1, $2) as r`;
const ADD = `insert into horsegpt_lockbox.app_parts (kind, app, fn, place, last_place, homes) values ($1, 'sample_app', $2, $3, $4, $5)`;
const download = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() x`)).x; };
const horse = async (owner) => { await as("authenticated", owner); return (await one(`insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id`)).id; };

/** A pretend app: its own table, its own functions and its own rows. Nothing shared is written again. */
async function sampleApp({ move = "update horsegpt.sample_notes x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;" } = {}) {
  await asOwner();
  await db.query(`create table horsegpt.sample_notes (id uuid primary key default gen_random_uuid(), user_id uuid, animal_id uuid references horsegpt.animals (id), body text unique);
    create function horsegpt.sample_app_my_data() returns jsonb language sql stable security definer set search_path = '' as $f$
      select jsonb_build_object('sample_notes', coalesce((select jsonb_agg(x.body) from horsegpt.sample_notes x where x.user_id = (select auth.uid())), '[]')) $f$;
    create function horsegpt.sample_app_horse_lines(p_animal uuid) returns table (place int, home text, line uuid) language sql stable security definer set search_path = '' as $f$
      select 900, 'sample_notes', x.id from horsegpt.sample_notes x where x.animal_id = p_animal $f$;
    create function horsegpt.sample_app_horse_move(p_home text, p_row uuid, p_from uuid, p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $f$
      declare v_now uuid; begin case p_home when 'sample_notes' then ${move} end case; return coalesce(v_now = p_to, false); end $f$;
    create function horsegpt.sample_app_horse_busy(p_animal uuid) returns text language sql stable security definer set search_path = '' as $f$
      select 'sample_notes' where exists (select 1 from horsegpt.sample_notes x where x.animal_id = p_animal and x.body = 'busy') $f$;
    revoke all on function horsegpt.sample_app_my_data(), horsegpt.sample_app_horse_lines(uuid), horsegpt.sample_app_horse_move(text, uuid, uuid, uuid), horsegpt.sample_app_horse_busy(uuid) from public, anon, authenticated;`);
  await db.query(ADD, ["export", "sample_app_my_data", 900, null, "{}"]);
  await db.query(ADD, ["horse_move", "sample_app_horse_move", 900, null, "{sample_notes}"]);
  await db.query(ADD, ["horse_lines", "sample_app_horse_lines", 900, 909, "{}"]);
  await db.query(ADD, ["horse_busy", "sample_app_horse_busy", 900, null, "{}"]);
}
const note = async (who, animal, body) => { await asOwner(); await db.query(`insert into horsegpt.sample_notes (user_id, animal_id, body) values ($1, $2, $3)`, [who, animal, body]); };

await check("the four shared functions still read the list, so a later file didn't write over them", async () => {
  const parts = await all(`select kind, app from horsegpt_lockbox.app_parts order by kind, place`);
  for (const [kind, fn] of Object.entries(SHARED)) {
    const { src } = await one(`select string_agg(p.prosrc, ' ') src from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname = $1`, [fn]);
    const apps = parts.filter((p) => p.kind === kind).map((p) => p.app);
    assert(apps.length > 0, `${fn} has no parts`);
    assert(src.includes("horsegpt_lockbox.app_parts"), `a later file wrote over horsegpt.${fn}, so these parts are no longer asked: ${apps.join(", ")}. Make that file's lines a part of its own`);
    none(`horsegpt.${fn} names an app, which belongs in that app's part`, (await all(`select fn from horsegpt_lockbox.app_parts`)).map((p) => p.fn).filter((f) => src.includes(f)));
  }
});

await check("every row in the list still fits its function, and no two apps give the same thing", async () => {
  await db.query(`update horsegpt_lockbox.app_parts set added_at = added_at`); // the guard looks at each row again
  const twice = await all(`select x.h from horsegpt_lockbox.app_parts p, unnest(p.homes) x(h) group by 1 having count(*) > 1`);
  none("moved by two apps", twice.map((r) => r.h));
  const who = await member(); const seen = new Map(); await as("authenticated", who);
  await asOwner(); const fns = await all(`select app, fn from horsegpt_lockbox.app_parts where kind = 'export' order by place`);
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: who, role: "authenticated" })]);
  for (const { app, fn } of fns) for (const { k } of await all(`select jsonb_object_keys(horsegpt.${fn}()) k`)) {
    assert(!seen.has(k), `${k} is in the download from both ${seen.get(k)} and ${app}`); seen.set(k, app);
  }
  const x = await download(who);
  assert(Object.keys(x).length === seen.size && seen.size > 60, `the download has ${Object.keys(x).length} parts of ${seen.size}`);
  for (const k of ["account", "horses", "messages_sent", "health_links", "race_picks"]) assert(k in x, `${k} is not in the download`);
});

await check("nobody but a database file reads or writes the list, or calls a part", async () => {
  const me = await member();
  const fns = await all(`select kind, fn from horsegpt_lockbox.app_parts`);
  const args = { export: "", horse_lines: "gen_random_uuid()", horse_busy: "gen_random_uuid()", horse_move: "'animal_photos', gen_random_uuid(), gen_random_uuid(), gen_random_uuid()" };
  for (const role of ["anon", "authenticated", "service_role"]) {
    for (const sql of [`select * from horsegpt_lockbox.app_parts`, `update horsegpt_lockbox.app_parts set fn = 'display_name'`, `delete from horsegpt_lockbox.app_parts`, `truncate horsegpt_lockbox.app_parts`,
      `insert into horsegpt_lockbox.app_parts (kind, app, fn, place) values ('export', 'mine', 'racing_my_data', 99)`]) { await as(role, me); await mustFail(sql, [], /permission denied/); }
  }
  for (const role of ["anon", "authenticated"]) for (const { kind, fn } of fns) { await as(role, me); await mustFail(`select horsegpt.${fn}(${args[kind]})`, [], /permission denied/); }
});

await check("even a database file can't list a function that doesn't fit", async () => {
  await asOwner();
  const put = (kind, fn, homes = "{}", last = null, place = 800) => [ADD, [kind, fn, place, last, homes]];
  const refused = async ([sql, params], why) => { await asOwner(); await mustFail(sql, params, why); };
  await refused(put("export", "no_such_function"), /there is no function/);
  await refused(put("export", "my_data_export"), /members can call/);
  await refused(put("export", "is_member"), /has to return jsonb/);
  await refused(put("export", "x(); drop table horsegpt.animals; --"), /there is no function/);
  await db.query(`create function horsegpt.sample_app_my_data() returns jsonb language sql volatile set search_path = '' as $$ select '{}'::jsonb $$; revoke all on function horsegpt.sample_app_my_data() from public, anon, authenticated`);
  await refused(put("export", "sample_app_my_data"), /has to be stable/);
  await db.query(`alter function horsegpt.sample_app_my_data() stable reset search_path`);
  await refused(put("export", "sample_app_my_data"), /needs set search_path/);
  await db.query(`alter function horsegpt.sample_app_my_data() set search_path = ''; create role sample_owner; grant create on schema horsegpt to sample_owner; alter function horsegpt.sample_app_my_data() owner to sample_owner`);
  await refused(put("export", "sample_app_my_data"), /another owner/);
  await db.query(`create function horsegpt.sample_app_horse_move(text, uuid, uuid, uuid) returns boolean language sql set search_path = '' as $$ select true $$; revoke all on function horsegpt.sample_app_horse_move(text, uuid, uuid, uuid) from public, anon, authenticated;
    create function horsegpt.sample_app_horse_lines(uuid) returns table (place int, home text, line uuid) language sql stable set search_path = '' as $$ select 1, 'a', $1 $$; revoke all on function horsegpt.sample_app_horse_lines(uuid) from public, anon, authenticated;`);
  await refused(put("horse_move", "sample_app_horse_move", "{animal_photos}"), /already moves animal_photos \(shared\)/);
  await refused(put("horse_move", "sample_app_horse_move"), /app_parts_shape/);
  await refused(put("horse_lines", "sample_app_horse_lines", "{}", 40, 30), /app_parts_lines_apart/);
});

await check("a new app joins the download and the merge with its own functions and rows alone", async () => {
  const before = await all(`select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) m from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any($1) order by 1`, [Object.values(SHARED)]);
  await sampleApp();
  const me = await member(), other = await member(); const kept = await horse(me), copy = await horse(me);
  await note(me, copy, "mine"); await note(other, null, "theirs");
  assert(JSON.stringify((await download(me)).sample_notes) === `["mine"]`, "the download has the wrong notes");
  await as("authenticated", me); const r = (await one(MERGE, [kept, copy])).r;
  assert(r.moved === 1 && r.left === 0, `moved ${r.moved}, left ${r.left}`);
  await asOwner(); assert((await one(`select animal_id a from horsegpt.sample_notes where body = 'mine'`)).a === kept, "the note didn't move");
  await as("authenticated", me); assert((await one(`select horsegpt.horse_unmerge($1) n`, [r.id])).n === 1, "the note didn't go back");
  await note(me, copy, "busy"); await as("authenticated", me); await mustFail(MERGE, [kept, copy], /HG_BUSY: sample_notes/);
  await asOwner(); const after = await all(`select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid)) m from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any($1) order by 1`, [Object.values(SHARED)]);
  assert(JSON.stringify(before) === JSON.stringify(after), "a shared function changed");
});

/** A copy with a height and a sample note on it. The height moves first, so a later fault has something to take back. */
async function mergeStops(why, setUp) {
  const me = await member(); const kept = await horse(me), copy = await horse(me);
  await db.query(`insert into horsegpt.horse_heights (animal_id, inches, measured_on) values ($1, 62, current_date)`, [copy]);
  await db.query(`update horsegpt.animals set color = 'Bay' where id = $1`, [copy]);
  await note(me, copy, "mine"); await setUp?.();
  await as("authenticated", me); await mustFail(MERGE, [kept, copy], why);
  await asOwner();
  const s = await one(`select (select count(*)::int from horsegpt.horse_heights where animal_id = $2) heights, (select count(*)::int from horsegpt.sample_notes where animal_id = $2) notes,
    (select color from horsegpt.animals where id = $1) color, (select audience from horsegpt.animals where id = $2) audience, (select count(*)::int from horsegpt.horse_merges where copy_id = $2) merges`, [kept, copy]);
  assert(s.heights === 1 && s.notes === 1 && s.color === null && s.audience !== "owner" && s.merges === 0, `something stayed moved: ${JSON.stringify(s)}`);
}
await check("a part that breaks half way stops the whole merge and nothing stays moved", async () => {
  await sampleApp({ move: "perform 1 / 0;" }); await mergeStops(/division by zero/);
});
await check("so does a part that doesn't know its own home, one that gives no answer, and one whose function is gone", async () => {
  await sampleApp({ move: "return null;" }); await mergeStops(/gave no answer for sample_notes/);
  await db.query(`create or replace function horsegpt.sample_app_horse_move(p_home text, p_row uuid, p_from uuid, p_to uuid) returns boolean language plpgsql security definer set search_path = '' as $f$ begin case p_home when 'other' then return true; end case; end $f$`);
  await db.query(`update horsegpt.sample_notes set body = 'older'`); await mergeStops(/case not found/);
  await db.query(`drop function horsegpt.sample_app_horse_move(text, uuid, uuid, uuid)`);
  await db.query(`update horsegpt.sample_notes set body = 'oldest' where body = 'mine'`); await mergeStops(/does not exist/);
});
await check("so do lines outside an app's own numbers, lines nothing can move, and an empty list", async () => {
  await sampleApp();
  await db.query(`savepoint part`);
  await mergeStops(/outside its own 901 to 909/, async () => { await db.query(`update horsegpt_lockbox.app_parts set place = 901 where fn = 'sample_app_horse_lines'`); });
  await asOwner(); await db.query(`rollback to savepoint part`);
  await mergeStops(/gave sample_notes, which no part can move/, async () => { await db.query(`delete from horsegpt_lockbox.app_parts where fn = 'sample_app_horse_move'`); });
  await asOwner(); await db.query(`rollback to savepoint part`);
  await mergeStops(/nothing checks whether the horse is busy/, async () => { await db.query(`delete from horsegpt_lockbox.app_parts where kind = 'horse_busy'`); });
  await asOwner(); await db.query(`rollback to savepoint part`);
  await mergeStops(/the horse merge has no lines/, async () => { await db.query(`delete from horsegpt_lockbox.app_parts where kind = 'horse_lines'`); });
  await asOwner(); await db.query(`delete from horsegpt_lockbox.app_parts where kind = 'export'`);
  const me = await member(); await as("authenticated", me); await mustFail(`select horsegpt.my_data_export()`, [], /the download has no parts/);
});
await check("a line the kept horse's own rules hold back stays on the copy, as before", async () => {
  await sampleApp(); await db.query(`create unique index on horsegpt.sample_notes (animal_id)`);
  const me = await member(); const kept = await horse(me), copy = await horse(me);
  await note(me, kept, "kept"); await note(me, copy, "mine");
  await as("authenticated", me); const r = (await one(MERGE, [kept, copy])).r;
  assert(r.moved === 0 && r.left === 1, `moved ${r.moved}, left ${r.left}`);
});
await check("signed out, there is no download", async () => {
  await as("anon", null); await mustFail(`select horsegpt.my_data_export()`, [], /permission denied/);
  await as("authenticated", null); await mustFail(`select horsegpt.my_data_export()`, [], /Sign in first/);
});
await finish();
