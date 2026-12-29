// Horse Health (20261226160000 to 160300): records an owner keeps back, fixing and putting back, the badge, watches and lists.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_health.mjs   (links and asks: rls_horse_health_links.mjs)
import { check, db, mustFail, as, finish } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { WITHDRAWALS } from "../../lib/withdrawal.ts";
import { add, audience, enter, flag, force, sees, setting } from "./harness/horse-health-helpers.mjs";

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

await check("hiding a record hides what it said before too, while it is there and after it is taken off", async () => {
  const w = await world();
  await enter(w.O);
  const r = await add(w.dash, "injury", "health"), copies = (who) => enter(who).then(() => cnt("select count(*) n from horsegpt.care_record_history where record_id = $1", [r.record_id]));
  await asOwner(); await db.query("update horsegpt.horse_shares set can_edit = true where animal_id = $1 and user_id = $2", [w.dash, w.V.id]);
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, '{\"title\": \"second\"}')", [r.record_id]);
  eq([await copies(w.O), await copies(w.V)], [1, 1], "the vet can edit, so reads the older words");
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [r.record_id]);
  eq([await copies(w.O), await copies(w.V)], [2, 0], "hidden now");
  await enter(w.O); const gone = (await one("select horsegpt.care_record_remove($1, 'mistake') h", [r.record_id])).h;
  eq([await copies(w.O), await copies(w.V)], [3, 0], "taken off");
  await enter(w.V); await mustFail("select horsegpt.care_record_put_back($1)", [gone], /HG_NOT_FOUND/);
  await enter(w.O); await db.query("select horsegpt.care_record_put_back($1)", [gone]);
  await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": false}')", [r.record_id]);
  ok(await copies(w.V) > 0, "shown again");
  await audience(w, "medical", "owner"); eq(await copies(w.V), 0, "the whole group kept");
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
  const r = await add(w.dash, "vaccine", "vaccines", { title: "Note from Sample Writer", details: { findings: "private words", givenBy: "Sample Vet", result: "fine" } });
  const h = await add(w.dash, "injury", "health");
  await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [h.record_id]);
  await enter(w.O); eq((await rows("select * from horsegpt.health_open_records($1)", [w.dash])).length, 0, "closed to start with");
  await audience(w, "medical", "members");
  await enter(w.O);
  const open = await rows("select * from horsegpt.health_open_records($1)", [w.dash]);
  eq(open.map((x) => [x.id, x.result]), [[r.record_id, "fine"]], "open records");
  ok(!JSON.stringify(open).includes("private words") && !JSON.stringify(open).includes("Sample Vet") && !JSON.stringify(open).includes("Sample Writer"), "leaked words");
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
  // Every answer below is also held against event check-in's own: the badge never says more than that does.
  let sixMonths = false;
  const badge = async () => {
    await enter(w.O); const { b } = await one("select horsegpt.health_papers_badge($1) b", [w.dash]);
    await asOwner(); const { c } = await one("select horsegpt.coggins_standing($1) is not null c", [w.dash]); if (!sixMonths) eq(b, c, "the badge and check-in disagree"); return b;
  };
  eq(await badge(), false, "none");
  await enter(w.O); await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_at) values ($1, 'travel', 'coggins', current_date - 30, '{"result":"Negative"}', now() - interval '3 hours')`, [w.dash]);
  eq(await badge(), true, "good");
  await enter(w.O); await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', 'coggins', current_date - 5, '{"result":"Waiting on the lab"}')`, [w.dash]);
  eq(await badge(), false, "a new test at the lab: the older negative doesn't stand in for it");
  await enter(w.O); await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', 'coggins', current_date - 2, '{"result":"POSITIVE"}')`, [w.dash]);
  eq(await badge(), false, "positive");
  await enter(w.O); await db.query("delete from horsegpt.care_records where animal_id = $1", [w.dash]);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, created_at) values ($1, 'travel', 'coggins', current_date - 200, '{"result":"Negative"}', now() - interval '3 hours')`, [w.dash]);
  eq(await badge(), true, "seven months, 12 month rule");
  for (const result of [null, "Rejected", "Suspect", "Inconclusive", "Not negative", "Negative, reactive", "Negative, retest", "Possibly negative", "Presumed negative", "Reactive",
    "Negative, positivo", "Positiva, neg", "Should be neg", "Awaiting negative", "Isn't negative", "Isn’t negative", "Negative?", "Tal vez negative", "Aún no: negative", "Never negative", "Seropositive, neg", "Positive, confirmation pending",
    "+, pending", "Reactor, pending", "EIA detected, pending", "Suspect, pending", "Posítivo, pending", "Neg, posítivo", "Not positive, pending", "Negative, pending"]) {
    await enter(w.O); const id = (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', 'coggins', current_date - 1, $2) returning id`, [w.dash, result ? { result } : {}])).id;
    eq(await badge(), false, `a newer test that says ${result ?? "nothing"}`);
    await enter(w.O); await db.query("delete from horsegpt.care_records where id = $1", [id]);
  }
  eq(await badge(), true, "the last answer again");
  for (const result of ["Pending", "Still waiting on the state lab", "Results pending (sent to lab)"]) {
    await enter(w.O); const id = (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details) values ($1, 'travel', 'coggins', current_date - 1, $2) returning id`, [w.dash, { result }])).id;
    eq(await badge(), false, `the older negative under ${result}`);
    await enter(w.O); await db.query("delete from horsegpt.care_records where id = $1", [id]);
  }
  for (const result of ["Non-reactive", "Non reactive", "Unreactive", "NEGATIVE (AGID)"]) {
    await enter(w.O); await db.query("update horsegpt.care_records set details = $2 where animal_id = $1", [w.dash, { result }]); eq(await badge(), true, result);
  }
  await setting("daysheet_coggins_months", 24); eq(await badge(), true, "Admin's 24 months");
  await enter(w.O); await db.query("update horsegpt.care_records set occurred_on = current_date - 400 where animal_id = $1", [w.dash]); eq(await badge(), false, "older than a year, whatever Admin's months");
  await enter(w.O); await db.query("update horsegpt.care_records set occurred_on = current_date - 200 where animal_id = $1", [w.dash]);
  sixMonths = true; await setting("daysheet_coggins_months", 6); eq(await badge(), false, "Admin's six months");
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

await check("an ad leaves out records and papers the owner keeps, by the box or by the group", async () => {
  const w = await world();
  await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]);
  const [a, b, c] = [await add(w.dash, "surgery", "health", { title: "sample surgery" }), await add(w.dash, "coggins", "travel"), await add(w.dash, "farrier", "farrier", { title: "sample trim" })];
  const file = async (name, record) => {
    const path = `${w.O.id}/horse-files/${name}`;
    await asOwner(); await db.query("insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, source, animal_id, visibility, status) values ($1, $2, $3, 'image/jpeg', 10, $4, 'horse_page', $5, 'team', 'saved')", [w.O.id, path, name, name.padEnd(64, "0").slice(0, 64).replace(/[^a-f0-9]/g, "a"), w.dash]);
    if (record) { await enter(w.O); await db.query("select horsegpt.care_record_fix($1, $2)", [record, { file_paths: [path] }]); }
  };
  await file("bill.jpg", a.record_id); await file("test.jpg", b.record_id); await file("side.jpg");
  await force("insert into horsegpt.listings (seller_id, animal_id, kind, title, price_cents, status, share_records) values ($1, $2, 'horse_sale', 'Sample horse', 100, 'active', true)", [w.O.id, w.dash]);
  const ad = (await one("select id from horsegpt.listings where animal_id = $1", [w.dash])).id;
  const shown = async (who) => { await enter(who); return (await rows("select title from horsegpt.listing_shared_records($1)", [ad])).map((r) => r.title).sort(); };
  eq(await shown(w.X), ["bill.jpg", "sample surgery", "sample trim", "side.jpg", "test.jpg"], "nothing kept yet");
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [a.record_id]);
  eq(await shown(w.X), ["sample trim", "side.jpg", "test.jpg"], "one record and its bill");
  await enter(w.O); await db.query("select horsegpt.care_record_remove($1)", [a.record_id]);
  eq(await shown(w.X), ["sample trim", "side.jpg", "test.jpg"], "taken off, still kept");
  await audience(w, "papers", "owner"); eq(await shown(w.X), ["sample trim", "side.jpg"], "a paper in a kept group");
  await audience(w, "medical", "owner"); eq(await shown(w.O), ["side.jpg"], "the seller's own preview says the same");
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
  eq(await cnt("select count(*) n from horsegpt.health_lists where list = 'withdrawal' and checked_on is distinct from case key when 'cetirizine' then date '2026-12-27' else date '2026-12-04' end"), 0, "drug times carry the day the page was read, as lib/withdrawal.ts does");
  const drugs = (await db.query("select key, label, (data ->> 'days')::int as days, data -> 'match' as match, data ->> 'note' as note from horsegpt.health_lists where list = 'withdrawal' order by sort")).rows;
  eq(JSON.stringify(drugs), JSON.stringify(WITHDRAWALS.map((d) => ({ key: d.key.replace(/-/g, "_"), label: d.label, days: d.days, match: d.match, note: d.note ?? null }))), "the database's drug times are the ones in lib/withdrawal.ts");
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
