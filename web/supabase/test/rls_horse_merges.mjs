// A horse's milestones and life status: editors write, viewers read, strangers of a private horse see nothing, and Admin's limits hold.
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const count = async (sql, p = []) => (await db.query(sql, p)).rowCount;
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); await db.query("release savepoint s"); return null; }
  catch (e) { await db.query("rollback to savepoint s"); return e.message; }
}
async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function horse(owner, visibility = "members") {
  await as(owner);
  return (await one(`insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', $1) returning id`, [visibility])).id;
}
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, value]); };
const ADD = `insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, pinned) values ($1, '2024-05-01', 'Win', $2, $3) returning id, created_by`;

const MERGE = `select horsegpt.horse_merge($1, $2) as r`;
const on = async (table, id) => { await asOwner(); return count(`select 1 from ${table} where animal_id = $1`, [id]); };
const AREA = "(select code from horsegpt.management_areas order by code limit 1)";

await check("an owner puts two copies together, everything moves, and taking it apart puts it all back", async () => {
  const me = await member(); const kept = await horse(me); const copy = await horse(me);
  await as(me);
  await db.query(`update horsegpt.animals set color = 'Bay' where id = $1`, [copy]);
  await db.query(ADD, [copy, "First win", false]);
  await db.query(`insert into horsegpt.horse_life (animal_id, about) values ($1, 'Mine already'), ($2, 'From the copy')`, [kept, copy]);
  await db.query(`insert into horsegpt.horse_heights (animal_id, inches, measured_on) values ($1, 62, current_date)`, [copy]).catch((e) => { throw new Error("height: " + e.message); });
  await db.query(`insert into horsegpt.horse_dna_tests (animal_id, test) values ($1, 'Sample panel')`, [copy]);
  await db.query(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at) values ($1, ${AREA}, 'Farrier', now() + interval '3 days')`, [copy]);
  const r = (await one(MERGE, [kept, copy])).r;
  assert(r.moved === 4 && r.left === 1, `moved ${r.moved}, left ${r.left}`);
  for (const t of ["horsegpt.horse_milestones", "horsegpt.horse_heights", "horsegpt.horse_dna_tests", "horsegpt.calendar_events"]) assert(await on(t, kept) === 1 && await on(t, copy) === 0, `${t} didn't move`);
  const a = await one(`select color, audience from horsegpt.animals where id = $1`, [kept]); const c = await one(`select audience from horsegpt.animals where id = $1`, [copy]);
  assert(a.color === "Bay", "a blank wasn't filled"); assert(c.audience === "owner", "others can still open the copy");
  assert(await count(`select 1 from core.graph_edges where from_uuid = $1 and to_uuid = $2 and relation_type = 'about' and is_active`, [r.id, kept]) === 1, "the merge isn't linked to the horse");
  await as(me); const mine = async () => (await db.query(`select id from horsegpt.my_horses()`)).rows.map((h) => h.id);
  assert((await mine()).join() === kept, "the copy is still on the list");
  assert(await count(`select 1 from horsegpt.animals where id = $1`, [copy]) === 0, "the copy still opens");
  assert((await one(`select horsegpt.horse_unmerge($1) as n`, [r.id])).n === 4, "not all of it went back"); assert((await mine()).length === 2, "the copy didn't come back to the list");
  for (const t of ["horsegpt.horse_milestones", "horsegpt.horse_heights", "horsegpt.horse_dna_tests", "horsegpt.calendar_events"]) assert(await on(t, copy) === 1 && await on(t, kept) === 0, `${t} didn't go back`);
  assert((await one(`select color from horsegpt.animals where id = $1`, [kept])).color === null, "the filled blank stayed");
  assert((await one(`select audience from horsegpt.animals where id = $1`, [copy])).audience === c0(await one(`select was from horsegpt.horse_merges where id = $1`, [r.id])), "the copy is still closed");
});
function c0(row) { return row.was.audience; }

await check("a story on the copy alone goes to the horse that is kept, in its writer's words, and comes back", async () => {
  const me = await member(); const kept = await horse(me); const copy = await horse(me);
  await as(me); await db.query(`insert into horsegpt.horse_life (animal_id, status, about, tribute) values ($1, 'retired', 'From the copy', 'Good horse')`, [copy]);
  await asOwner(); await db.query(`set local session_replication_role = replica`); await db.query(`update horsegpt.horse_life set updated_at = '2024-01-01' where animal_id = $1`, [copy]); await db.query(`set local session_replication_role = origin`);
  await as(me); const r = (await one(MERGE, [kept, copy])).r;
  assert(r.moved === 1 && r.left === 0, `moved ${r.moved}, left ${r.left}`);
  const life = async (id) => { await asOwner(); return one(`select status, about, tribute, updated_by, updated_at::date::text as day from horsegpt.horse_life where animal_id = $1`, [id]); };
  const now = await life(kept);
  assert(now?.status === "retired" && now.about === "From the copy" && now.tribute === "Good horse", "the story isn't on the kept horse");
  assert(now.updated_by === me && now.day === "2024-01-01", "the move was stamped as a change to the words");
  await as(me); await db.query(`update horsegpt.horse_life set animal_id = $2 where animal_id = $1`, [kept, copy]);
  assert(await life(kept) && !(await life(copy)), "a story changed horses outside a merge");
  await as(me); assert((await one(`select horsegpt.horse_unmerge($1) as n`, [r.id])).n === 1, "it didn't go back");
  assert((await life(copy))?.about === "From the copy" && !(await life(kept)), "the story isn't back on the copy");
});

await check("someone else's horse, two different horses, and a horse in a sale are all refused", async () => {
  const me = await member(); const other = await member(); const a = await horse(me); const b = await horse(me); const theirs = await horse(other);
  await as(me); assert((await refusal(MERGE, [a, theirs]))?.includes("HG_NOT_ALLOWED"), "took in another member's horse");
  await as(other); assert((await refusal(MERGE, [theirs, b]))?.includes("HG_NOT_ALLOWED"), "a stranger merged mine");
  await as(me); await db.query(`update horsegpt.animals set foal_year = case id when $1 then 2015 else 2019 end where id in ($1, $2)`, [a, b]);
  assert((await refusal(MERGE, [a, b]))?.includes("HG_DIFFERENT"), "two foaling years went together");
  await db.query(`update horsegpt.animals set foal_year = null where id = $1`, [b]);
  await asOwner(); await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'vet')`, [b, other]).catch((e) => { throw new Error("share: " + e.message); });
  await as(me); assert((await refusal(MERGE, [a, b]))?.includes("HG_BUSY: horse_shares"), "a shared copy went in");
});

await check("the copy's trips go to the horse that is kept and come back; a trip that already has both horses is left alone", async () => {
  const me = await member(); const kept = await horse(me); const copy = await horse(me);
  await as(me);
  const trip = async (ids) => (await one(`insert into horsegpt.trips (created_by, title, leave_on, animal_ids) values ($1, 'Sample haul', current_date + 3, $2) returning id`, [me, ids])).id;
  const a = await trip([copy]); const both = await trip([kept, copy]);
  for (const [t, h] of [[a, copy], [both, kept], [both, copy]]) await db.query(`insert into horsegpt.trip_horses (trip_id, animal_id, horse_name) values ($1, $2, 'Dusty')`, [t, h]);
  const ids = async (t) => { await asOwner(); return (await one(`select animal_ids from horsegpt.trips where id = $1`, [t])).animal_ids.join(); };
  const line = async (t) => { await asOwner(); return (await db.query(`select animal_id from horsegpt.trip_horses where trip_id = $1`, [t])).rows.map((r) => r.animal_id).sort().join(); };
  const r = (await one(MERGE, [kept, copy])).r;
  assert(await ids(a) === kept && await line(a) === kept, "the copy's trip didn't move");
  assert(await ids(both) === [kept, copy].join() && await line(both) === [kept, copy].sort().join(), "a trip with both horses was changed");
  await as(me); await db.query(`select horsegpt.horse_unmerge($1)`, [r.id]);
  assert(await ids(a) === copy && await line(a) === copy, "the trip isn't back on the copy");
});

await check("one merge at a time, Admin can switch it off, and nobody writes the list by hand", async () => {
  const me = await member(); const other = await member(); const a = await horse(me); const b = await horse(me); const c = await horse(me);
  await as(me); const r = (await one(MERGE, [a, b])).r;
  assert((await refusal(MERGE, [c, b]))?.includes("HG_ALREADY"), "the same copy went in twice");
  assert((await refusal(`update horsegpt.horse_merges set undone_at = now()`))?.includes("permission denied"), "a member wrote the list");
  await as(other); assert((await refusal(`select horsegpt.horse_unmerge($1)`, [r.id]))?.includes("HG_NOT_ALLOWED"), "a stranger took it apart");
  assert(await count(`select 1 from horsegpt.horse_merges where id = $1`, [r.id]) === 0, "a stranger read it");
  await asOwner(); await db.query(`update horsegpt.system_settings set value = 'false'::jsonb where key = 'horse_merge_on'`);
  await as(me); assert((await refusal(MERGE, [a, c]))?.includes("HG_OFF"), "it ran while switched off");
});

await check("every table that names a horse is sorted: it moves, it stops the merge, or it stays", async () => {
  const leaves = ["ai_reviews", "app_runs", "barn_messages", "horse_alerts", "horse_cards", "horse_field_settings", "horse_limits", "horse_merges", "horse_record_answers", "horse_revisions", "horse_tag_notes", "horse_tags", "horse_uses", "horse_views", "result_upload_rows"];
  const sorted = (await one(`select string_agg(pg_get_functiondef(p.oid), ' ') as src from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname in ('horse_merge_lines', 'horse_merge_busy')`)).src;
  const places = (await db.query(`select n.nspname || '.' || t.relname as home, t.relname as name, a.attname as col from pg_constraint c join pg_class t on t.oid = c.conrelid join pg_namespace n on n.oid = t.relnamespace
    join pg_attribute a on a.attrelid = t.oid and a.attnum = c.conkey[1] where c.contype = 'f' and c.confrelid = 'horsegpt.animals'::regclass`)).rows;
  const missed = places.filter((p) => p.name !== "animal_ties" && !leaves.includes(p.name) && !sorted.includes(`from ${p.home} x where x.${p.col} = p_animal`)).map((p) => `${p.home}.${p.col}`);
  assert(places.length > 50 && missed.length === 0, `not sorted: ${missed.join(", ")}`);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);
