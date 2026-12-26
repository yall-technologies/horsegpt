// Horse Health (20261225160000 to 160300): records an owner keeps back, fixing and putting back, links, asks and watches.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_health.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const enter = async (who) => { await asOwner(); await as("authenticated", who.id); };
const server = async () => { await asOwner(); await as("service_role", null); };
const setting = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]); };
const flag = async (key, on) => { await asOwner(); await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]); };
const add = async (horse, kind, area, extra = {}) => (await one(
  "select horsegpt.care_record_add(p_animal => $1, p_area => $2, p_kind => $3, p_occurred_on => $4, p_details => $5, p_title => $6, p_next_due_on => $7, p_expires_on => $8, p_remind_minutes => '{60}') as r",
  [horse, area, kind, extra.on ?? "2026-10-01", extra.details ?? {}, extra.title ?? kind, extra.due ?? null, extra.expires ?? null])).r;
const sees = (id) => cnt("select count(*) n from horsegpt.care_records where id = $1", [id]);
const audience = async (w, group, who) => { await enter(w.O); await db.query("select horsegpt.horse_set_field_audience($1, $2, $3)", [w.dash, group, who]); };
const nextYear = "(current_date + 300)::text";

await check("nothing changes until an owner picks: the vet and the barn read what they read before", async () => {
  const w = await world();
  await enter(w.O);
  const r = await add(w.dash, "surgery", "health");
  for (const who of [w.O, w.V, w.S]) { await enter(who); eq(await sees(r.record_id), 1, "sees the record"); }
  for (const who of [w.N, w.X]) { await enter(who); eq(await sees(r.record_id), 0, "no health rights"); }
});

await check("only me hides one record, and a group kept to the owner hides all of it, everywhere but from its writer", async () => {
  const w = await world();
  await enter(w.O);
  const [a, b] = [await add(w.dash, "injury", "health"), await add(w.dash, "coggins", "travel")];
  await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [a.record_id]);
  await enter(w.V);
  eq([await sees(a.record_id), await sees(b.record_id)], [0, 1], "one hidden");
  eq(await cnt("select count(*) n from horsegpt.care_report($1) where title = 'injury'", [w.dash]), 0, "not in the report either");
  const mine = await add(w.dash, "vet_visit", "health");
  await audience(w, "medical", "owner"); await audience(w, "papers", "owner");
  await enter(w.V);
  eq([await sees(b.record_id), await sees(mine.record_id)], [0, 1], "the vet keeps what the vet wrote");
  await enter(w.O);
  eq(await cnt("select count(*) n from horsegpt.care_records where animal_id = $1", [w.dash]), 3, "the owner sees all");
  await enter(w.S);
  await mustFail("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [mine.record_id], /HG_/);
});

await check("medicine plans and feed plans follow the owner's choice too", async () => {
  const w = await world();
  await enter(w.O);
  await db.query("select horsegpt.medication_plan_create($1, 'Sample paste', now(), 3)", [w.dash]);
  await enter(w.V); eq(await cnt("select count(*) n from horsegpt.medication_plans"), 1, "before");
  await audience(w, "regimens", "owner");
  await enter(w.V); eq(await cnt("select count(*) n from horsegpt.medication_plans"), 0, "after");
});

await check("opened to members: what and when, never notes, names or a hidden record; the switch closes it", async () => {
  const w = await world();
  await enter(w.O);
  await db.query("update horsegpt.animals set visibility = 'members', audience = 'public' where id = $1", [w.dash]).catch(() => {});
  const r = await add(w.dash, "vaccine", "vaccines", { details: { findings: "private words", givenBy: "Sample Vet", result: "fine" } });
  const h = await add(w.dash, "injury", "health");
  await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [h.record_id]);
  await enter(w.O); eq((await rows("select * from horsegpt.health_open_records($1)", [w.dash])).length, 0, "closed to start with");
  await audience(w, "medical", "members");
  await enter(w.O);
  const open = await rows("select * from horsegpt.health_open_records($1)", [w.dash]);
  eq(open.map((x) => [x.id, x.result]), [[r.record_id, "fine"]], "open records");
  ok(!JSON.stringify(open).includes("private words") && !JSON.stringify(open).includes("Sample Vet"), "leaked words");
  await flag("health_open_groups", false);
  await enter(w.O); eq((await rows("select * from horsegpt.health_open_records($1)", [w.dash])).length, 0, "switched off");
});

await check("a report made for a link leaves out what its owner kept to themselves", async () => {
  const w = await world();
  await enter(w.O);
  await add(w.dash, "illness", "health");
  const kept = await add(w.dash, "injury", "health", { title: "kept back" });
  await db.query("update horsegpt.care_records set only_me = true where id = $1", [kept.record_id]);
  const titles = (await rows("select title from horsegpt.health_report_to_share($1)", [w.dash])).map((r) => r.title);
  eq([titles.length, titles.includes("kept back")], [1, false], "shared");
  eq(await cnt("select count(*) n from horsegpt.care_report($1)", [w.dash]), 2, "the owner's own copy has both");
  await enter(w.X); eq((await rows("select 1 from horsegpt.health_report_to_share($1)", [w.dash])).length, 0, "a stranger");
});

await check("the badge is only for a good Coggins: a positive one or an old one never shows as current", async () => {
  const w = await world();
  const badge = async () => { await enter(w.O); return (await one("select horsegpt.health_papers_badge($1) b", [w.dash])).b; };
  eq(await badge(), false, "none");
  await enter(w.O); await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_at) values ($1, 'travel', 'coggins', current_date - 30, '{"result":"Negative"}', now() - interval '3 hours')`, [w.dash]);
  eq(await badge(), true, "good");
  await enter(w.O); await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', 'coggins', current_date - 5, '{"result":"Waiting on the lab"}')`, [w.dash]);
  eq(await badge(), true, "a new test at the lab leaves the last answer standing");
  await enter(w.O); await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', 'coggins', current_date - 2, '{"result":"POSITIVE"}')`, [w.dash]);
  eq(await badge(), false, "positive");
  await enter(w.O); await db.query("delete from horsegpt.care_records where animal_id = $1", [w.dash]);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on) values ($1, 'travel', 'coggins', current_date - 200)`, [w.dash]);
  eq(await badge(), true, "seven months, 12 month rule");
  await setting("daysheet_coggins_months", 6); eq(await badge(), false, "Admin's six months");
});

await check("fixing a record moves its date on the calendar and keeps what it said before", async () => {
  const w = await world();
  await enter(w.O);
  const r = await add(w.dash, "vaccine", "vaccines", { due: "2027-03-01", details: { product: "Old name", lot: "A1" } });
  await db.query("select horsegpt.care_record_fix($1, $2, (select version from horsegpt.care_records where id = $1))", [r.record_id, { next_due_on: "2027-04-02", title: "Flu", details: { product: "New name", lot: null } }]);
  const now = await one("select title, next_due_on::text d, details from horsegpt.care_records where id = $1", [r.record_id]);
  eq([now.title, now.d, now.details], ["Flu", "2027-04-02", { product: "New name" }], "fixed");
  eq((await one("select (starts_at at time zone tz)::date::text d from horsegpt.calendar_events where id = $1", [r.event_id])).d, "2027-04-02", "calendar");
  const h = await rows("select action, before ->> 'title' t, before -> 'details' ->> 'lot' lot, changed_by from horsegpt.care_record_history where record_id = $1", [r.record_id]);
  eq(h.map((x) => [x.action, x.t, x.lot, x.changed_by]), [["changed", "vaccine", "A1", w.O.id]], "one line of history, by whom");
  await mustFail("select horsegpt.care_record_fix($1, '{\"title\":\"x\"}', 1)", [r.record_id], /HG_STALE/);
  await enter(w.C); await mustFail("select horsegpt.care_record_fix($1, '{\"title\":\"x\"}')", [r.record_id], /HG_/);
  await enter(w.X); eq(await cnt("select count(*) n from horsegpt.care_record_history"), 0, "a stranger reads no history");
});

await check("a date added later goes on the calendar like one added at the start", async () => {
  const w = await world();
  await enter(w.O);
  const r = await add(w.dash, "vaccine", "vaccines", { title: "Sample shot" });
  await db.query("select horsegpt.care_record_fix($1, '{\"next_due_on\": \"2027-10-01\"}', null, 'America/Chicago')", [r.record_id]);
  const e = await one("select e.title, e.record_kind, (e.starts_at at time zone e.tz)::date::text d from horsegpt.calendar_events e join horsegpt.care_records c on c.calendar_event_id = e.id where c.id = $1", [r.record_id]);
  eq(e, { title: "Sample shot due", record_kind: "vaccine", d: "2027-10-01" }, "on the calendar");
  await db.query("select horsegpt.care_record_fix($1, '{\"next_due_on\": \"2027-11-01\"}')", [r.record_id]);
  eq(await cnt("select count(*) n from horsegpt.calendar_events where source_id = $1", [r.record_id]), 1, "moved, not doubled");
});

await check("taken off and put back: the record, its due date, its reminder and its cost come back", async () => {
  const w = await world();
  await enter(w.O);
  const r = await add(w.dash, "farrier", "farrier", { due: "2027-03-01" });
  await db.query("insert into horsegpt.expenses (animal_id, kind, amount_cents, spent_on, care_record_id) values ($1, 'farrier', 12000, current_date, $2)", [w.dash, r.record_id]);
  const h = (await one("select horsegpt.care_record_remove($1, 'wrong horse') h", [r.record_id])).h;
  eq([await sees(r.record_id), await cnt("select count(*) n from horsegpt.calendar_events where id = $1", [r.event_id])], [0, 0], "gone everywhere");
  eq((await one("select reason from horsegpt.care_record_history where id = $1", [h])).reason, "wrong horse", "why");
  await enter(w.X); await mustFail("select horsegpt.care_record_put_back($1)", [h], /HG_NOT_FOUND/);
  await enter(w.O); await db.query("select horsegpt.care_record_put_back($1)", [h]);
  eq([await sees(r.record_id), await cnt("select count(*) n from horsegpt.event_reminders where event_id = $1", [r.event_id]),
    await cnt("select count(*) n from horsegpt.expenses where care_record_id = $1", [r.record_id])], [1, 1, 1], "all back");
  await mustFail("select horsegpt.care_record_put_back($1)", [h], /HG_NOT_FOUND/);
});

await check("a dose ticked by mistake opens again when its record is taken off", async () => {
  const w = await world();
  await enter(w.O);
  const p = (await one("select horsegpt.medication_plan_create($1, 'Sample paste', now(), 3) r", [w.dash])).r;
  const at = (await one("select starts_at from horsegpt.calendar_events where id = $1", [p.event_id])).starts_at;
  const d = (await one("select horsegpt.calendar_complete($1, (select starts_at from horsegpt.calendar_events where id = $1), 'done') r", [p.event_id])).r;
  ok(at && d.record_id, "ticked");
  await db.query("select horsegpt.care_record_remove($1)", [d.record_id]);
  eq((await one("select status from horsegpt.calendar_occurrences where event_id = $1", [p.event_id])).status, "open", "open again");
});

await check("a horse and an account can still be deleted, and their history goes along", async () => {
  const w = await world();
  await enter(w.O); await add(w.dash, "injury", "health");
  const gone = await add(w.dash, "illness", "health"); await db.query("select horsegpt.care_record_remove($1)", [gone.record_id]);
  await asOwner(); await db.query("delete from horsegpt.animals where id = $1", [w.dash]);
  eq(await cnt("select count(*) n from horsegpt.care_record_history where animal_id = $1", [w.dash]), 0, "history gone");
  await enter(w.C); await add(w.rio, "injury", "health");
  await asOwner(); await db.query("delete from auth.users where id = $1", [w.C.id]);
});

// A change the app itself never makes this way: the checks on it are set aside for one line.
const force = async (sql, args) => { await asOwner(); await db.query("set local session_replication_role = replica"); await db.query(sql, args); await db.query("set local session_replication_role = origin"); };
const link = async (w, o = {}) => {
  await enter(w.O);
  const path = `${w.O.id}/care-share/${Math.random().toString(36).slice(2)}.csv`;
  const id = (await one("select horsegpt.health_share_add($1, $2, now() + interval '3 days', 'For the vet', $3, true) i", [w.dash, path, o.files ?? []])).i;
  return { id, path };
};
const open = async (path) => { await server(); return (await one("select horsegpt.health_share_open($1) o", [path])).o; };

await check("a link counts who opened it, takes notes up to Admin's number, and a kept note is a vet visit", async () => {
  const w = await world(), l = await link(w);
  eq((await open(l.path)).open, true, "opens");
  await setting("health_share_notes_max", 1); await server();
  const say = async () => { await server(); return (await one("select horsegpt.health_share_note($1, 'Sample Vet', 'Sample Clinic', 'Looks sound') k", [l.path])).k; };
  eq([await say(), await say()], [true, false], "one note");
  eq((await open(l.path)).notes, false, "note box closed");
  await enter(w.O);
  eq(await cnt("select count(*) n from horsegpt.health_share_views where share_id = $1", [l.id]), 2, "views");
  const n = await one("select id from horsegpt.health_share_notes where share_id = $1", [l.id]);
  await db.query("select horsegpt.health_share_note_keep($1)", [n.id]);
  eq((await one("select kind, details ->> 'findings' f from horsegpt.care_records where animal_id = $1", [w.dash])), { kind: "vet_visit", f: "Looks sound" }, "kept");
  eq(await cnt("select count(*) n from horsegpt.notifications where kind = 'health_note'"), 1, "told");
  await enter(w.V); eq([await cnt("select count(*) n from horsegpt.health_shares"), await cnt("select count(*) n from horsegpt.health_share_views")], [0, 0], "nobody else's business");
  await mustFail("select horsegpt.health_share_open($1)", [l.path], /permission denied/);
});

await check("a link stops when taken back, when time is up, when the horse is sold and when switched off", async () => {
  const w = await world(), [a, b, c, d] = [await link(w), await link(w), await link(w), await link(w)];
  await enter(w.O); await db.query("select horsegpt.health_share_end($1)", [a.id]); eq((await open(a.path)).open, false, "taken back");
  await asOwner(); await db.query("update horsegpt.health_shares set expires_at = now() - interval '1 minute' where id = $1", [b.id]); eq((await open(b.path)).open, false, "time up");
  await flag("health_share_links", false); eq((await open(d.path)).open, false, "off"); await flag("health_share_links", true);
  eq((await open(c.path)).open, true, "still open");
  await force("update horsegpt.animals set owner_id = $2, farm_id = null where id = $1", [w.dash, w.X.id]);
  eq((await open(c.path)).open, false, "sold");
  eq((await open("nobody/care-share/x.csv")).known, false, "older links have no row");
});

await check("links: not somebody else's horse, folder or file, and no more than Admin's number", async () => {
  const w = await world();
  await enter(w.X); await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [w.dash, `${w.X.id}/care-share/a.csv`], /HG_NOT_YOURS/);
  await enter(w.O); await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [w.dash, `${w.X.id}/care-share/a.csv`], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day', null, $3)", [w.dash, `${w.O.id}/care-share/a.csv`, [`${w.X.id}/secret.jpg`]], /HG_NOT_YOURS/);
  await setting("health_shares_max", 1); await link(w);
  await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [w.dash, `${w.O.id}/care-share/b.csv`], /HG_RATE_LIMIT/);
});

await check("a member under 18 can make a link, but nobody can write back through it", async () => {
  const w = await world();
  await force("update horsegpt.accounts set is_18_plus = false where user_id = $1", [w.O.id]);
  const l = await link(w);
  eq((await open(l.path)).notes, false, "no note box");
});

await check("asking to see records: the owner says yes for a number of days, and it ends by itself", async () => {
  const w = await world(), r = await (async () => { await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]); return add(w.dash, "injury", "health"); })();
  await enter(w.X); eq(await sees(r.record_id), 0, "before");
  const q = (await one("select horsegpt.health_ask($1, 'buying') i", [w.dash])).i;
  await mustFail("select horsegpt.health_ask($1, 'buying')", [w.dash], /HG_ALREADY/);
  await mustFail("select horsegpt.health_ask_answer($1, true, 30)", [q], /HG_NOT_FOUND/);
  await enter(w.V); await mustFail("select horsegpt.health_ask_answer($1, true, 30)", [q], /HG_NOT_FOUND/);
  await enter(w.O); await db.query("select horsegpt.health_ask_answer($1, true, 30)", [q]);
  await enter(w.X); eq(await sees(r.record_id), 1, "after yes");
  await mustFail("select horsegpt.care_record_remove($1)", [r.record_id], /HG_NOT_YOURS/);
  await asOwner(); await db.query("update horsegpt.horse_shares set expires_at = now() - interval '1 minute' where animal_id = $1 and user_id = $2", [w.dash, w.X.id]);
  await enter(w.X); eq(await sees(r.record_id), 0, "time up");
});

await check("asks: a day's limit, a private horse and a no", async () => {
  const w = await world();
  await enter(w.X); await mustFail("select horsegpt.health_ask($1, 'buying')", [w.dash], /HG_NOT_FOUND/);
  await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]);
  await setting("health_asks_per_day", 1); await enter(w.X);
  const q = (await one("select horsegpt.health_ask($1, 'other') i", [w.dash])).i;
  await enter(w.O); await db.query("select horsegpt.health_ask_answer($1, false)", [q]);
  await enter(w.X); eq(await cnt("select count(*) n from horsegpt.horse_shares"), 0, "no share");
  await mustFail("select horsegpt.health_ask($1, 'other')", [w.dash], /HG_DAILY_LIMIT/);
});

await check("watching a horse puts Admin's number of checks on the calendar, once, and ends cleanly", async () => {
  const w = await world();
  await enter(w.O);
  const id = (await one("select horsegpt.health_watch_start($1, now(), 'America/Chicago', null, 'Shared a trailer') i", [w.dash])).i;
  const e = await one("select e.id, repeat_count, repeat_interval, status from horsegpt.calendar_events e where source_id = $1", [id]);
  eq([e.repeat_count, e.repeat_interval], [28, 12], "14 days, twice a day");
  await mustFail("select horsegpt.health_watch_start($1, now(), 'UTC')", [w.dash], /HG_ALREADY/);
  await enter(w.X); await mustFail("select horsegpt.health_watch_end($1)", [id], /HG_NOT_FOUND/); eq(await cnt("select count(*) n from horsegpt.health_watches"), 0, "a stranger sees no watch");
  await enter(w.O); await db.query("select horsegpt.health_watch_end($1)", [id]);
  eq((await one("select status from horsegpt.calendar_events where id = $1", [e.id])).status, "cancelled", "checks stop");
});

await check("a watch whose days are up makes room for the next one by itself", async () => {
  const w = await world();
  await enter(w.O);
  const old = (await one("select horsegpt.health_watch_start($1, now(), 'UTC') i", [w.dash])).i;
  await asOwner(); await db.query("update horsegpt.health_watches set starts_on = current_date - 20, ends_on = current_date - 7 where id = $1", [old]);
  await enter(w.O); await db.query("select horsegpt.health_watch_start($1, now(), 'UTC')", [w.dash]);
  eq(await cnt("select count(*) n from horsegpt.health_watches where animal_id = $1 and ended_at is null", [w.dash]), 1, "one open watch");
});

await check("lists: members read, only admins change, and a new kind can be saved on a horse", async () => {
  const w = await world(), row = ["kind", "sample_scan", "Sample scan", { area: "health", kind: "sample_scan", tab: "vet", fields: ["findings"] }];
  await enter(w.O);
  ok(await cnt("select count(*) n from horsegpt.health_lists") > 80, "members read");
  await mustFail("insert into horsegpt.health_lists (list, key, label, data) values ($1, $2, $3, $4)", row, /row-level security/);
  eq((await db.query("update horsegpt.health_lists set label = 'x'")).rowCount, 0, "member changed a list");
  await enter(w.AD); await db.query("insert into horsegpt.health_lists (list, key, label, data) values ($1, $2, $3, $4)", row);
  await enter(w.O); ok((await add(w.dash, "sample_scan", "health")).record_id, "saved");
});

await check("kept to yourself from the first moment, and photos go only where the record goes", async () => {
  const w = await world();
  await enter(w.O);
  const r = await add(w.dash, "injury", "health", { details: { only_me: true, findings: "private words" } });
  eq(await one("select only_me, details ? 'only_me' as left from horsegpt.care_records where id = $1", [r.record_id]), { only_me: true, left: false }, "moved off the boxes");
  const file = `${w.O.id}/horse-files/a/photo.jpg`;
  await asOwner(); await db.query("insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, source, animal_id, visibility, status) values ($1, $2, 'photo.jpg', 'image/jpeg', 10, repeat('a', 64), 'horse_page', $3, 'team', 'saved')", [w.O.id, file, w.dash]);
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, $2)", [r.record_id, { file_paths: [file] }]);
  await db.query("select horsegpt.care_record_fix($1, $2)", [r.record_id, { file_paths: [file, `${w.V.id}/horse-files/b/other.jpg`] }]);
  eq((await one("select file_paths p from horsegpt.care_records where id = $1", [r.record_id])).p, [file], "somebody else's file is left off");
  const opens = async (who) => { await enter(who); return (await one("select horsegpt.can_see_record_file($1) y", [file])).y; };
  eq([await sees(r.record_id), await opens(w.O), await opens(w.V)], [1, true, false], "hidden record, hidden photo");
  await enter(w.V); eq(await sees(r.record_id), 0, "the vet never saw it");
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": false}')", [r.record_id]);
  eq([await opens(w.V), await opens(w.N), await opens(w.X)], [true, false, false], "shown to who may see the record");
});

await check("signed-out visitors reach none of it", async () => {
  await asOwner(); await as("anon", null);
  for (const t of ["health_lists", "care_record_history", "health_shares", "health_share_views", "health_share_notes", "health_asks", "health_watches"]) await mustFail(`select 1 from horsegpt.${t}`, [], /permission denied/);
  await mustFail(`select horsegpt.health_papers_badge(gen_random_uuid())`, [], /permission denied/);
  await mustFail(`select ${nextYear}, horsegpt.health_share_open('x')`, [], /permission denied/);
});

await finish();
