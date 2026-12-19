// Barn and horse care: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_care_2.mjs
// Part 2 of 4.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, rows, one, cnt, eq, ok, world } from "./harness/barn_care-helpers.mjs";

await check("medication plan: 10 doses twice a day make exactly 10 dated doses, then stop; reminders follow the doses", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await one(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'Bute', p_starts_at => now() + interval '20 minutes',
     p_doses => 10, p_every_hours => 12, p_dose => 1, p_dose_unit => 'g', p_remind_minutes => 15) j`, [w.dash]);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range(now(), now() + interval '30 days') where event_id = $1`, [p.j.event_id]), 10, "doses");
  const last = await one(`select max(occurrence_no) m from horsegpt.calendar_range(now(), now() + interval '30 days') where event_id = $1`, [p.j.event_id]);
  eq(last.m, 10, "last dose number");
  ok((await one(`select ends_on = ((starts_at + interval '108 hours') at time zone 'UTC')::date b from horsegpt.medication_plans where id = $1`, [p.j.plan_id])).b, "plan end date");
  await asOwner();
  await db.query(`select horsegpt.care_tick()`);
  const q = await cnt(`select count(*) n from horsegpt.care_notifications where event_id = $1`, [p.j.event_id]);
  ok(q >= 2 && q <= 3, `expected 2-3 queued dose reminders in the next day, got ${q}`);
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.medication_plans`), 0, "no-health staff sees medications");
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'x', p_starts_at => now(), p_doses => 2)`, [w.dash], /row-level security/);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'x', p_starts_at => now(), p_doses => 0)`, [w.dash], /HG_DOSES/);
});
await check("'Farrier done' logs the visit and books the next one 6 weeks out, with the same reminders", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const prov = (await one(`insert into horsegpt.providers (kind, name, phone) values ('farrier', 'Sam Shoes', '555-123-4567') returning id`)).id;
  const ev = (await one(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, record_kind, repeat_after_done_days, provider_id)
     values ($1, 'farrier', 'Farrier', now() - interval '1 hour', 'farrier', 42, $2) returning id`, [w.dash, prov])).id;
  await db.query(`select horsegpt.calendar_set_reminders($1, '{1440}')`, [ev]);
  await as("authenticated", w.S.id);
  const r = await one(`select horsegpt.calendar_complete($1, p_details => '{"work":"reset, pads"}') j`, [ev]);
  const rec = await one(`select kind, area_code, details ->> 'work' work, provider_id, next_due_on - current_date d from horsegpt.care_records where id = $1`, [r.j.record_id]);
  eq([rec.kind, rec.area_code, rec.work, rec.provider_id, rec.d], ["farrier", "farrier", "reset, pads", prov, 42], "visit record");
  const nx = await one(`select (starts_at at time zone 'UTC')::date - current_date d, status from horsegpt.calendar_events where id = $1`, [r.j.next_event_id]);
  eq([nx.d, nx.status], [42, "open"], "next visit");
  eq((await one(`select status from horsegpt.calendar_events where id = $1`, [ev])).status, "done", "first marked done");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.event_reminders where event_id = $1`, [r.j.next_event_id]), 1, "reminder copied");
  await as("authenticated", w.C.id);
  await mustFail(`select horsegpt.calendar_complete($1)`, [r.j.next_event_id], /HG_NOT_FOUND/);
});
await check("tasks: assignees see and complete them; staff without edit can complete their own; bad assignee and no-health refused", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const s = await one(`select id from horsegpt.barn_members where user_id = $1`, [w.N.id]);
  await db.query(`select horsegpt.barn_member_update($1, p_can_edit => false)`, [s.id]);
  const t = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, assignees)
     values ($1, 'staff', 'task', 'Clean water tanks', now(), $2) returning id`, [w.barn, [w.N.id]])).id;
  await mustFail(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at, assignees) values ($1, 'staff', 'x', now(), $2)`, [w.barn, [w.X.id]], /HG_BAD_ASSIGNEE/);
  const h = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at) values ($1, 'health', 'Vet day', now()) returning id`, [w.barn])).id;
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where id = $1`, [h]), 0, "no-health staff sees health item");
  await mustFail(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at) values ($1, 'staff', 'x', now())`, [w.barn], /row-level security/);
  const r = await one(`select horsegpt.calendar_complete($1) j`, [t]);
  eq(r.j.status, "done", "assignee completed");
  eq((await one(`select done_by from horsegpt.calendar_events where id = $1`, [t])).done_by, w.N.id, "who did it");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events`), 0, "client sees barn tasks");
  await mustFail(`select horsegpt.calendar_complete($1)`, [t], /HG_NOT_FOUND/);
  await as("authenticated", w.X.id);
  eq((await db.query(`update horsegpt.calendar_events set title = 'x'`)).rowCount, 0, "stranger edited");
  eq((await db.query(`delete from horsegpt.calendar_events`)).rowCount, 0, "stranger deleted");
});
await check("one date at a time: skip, move and reopen; moved dates show at the new time; offline resend ignored; wrong date refused", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const e = (await one(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, repeat_freq) values ($1, 'barn', 'Turnout', '2026-05-01 08:00Z', 'daily') returning id`, [w.dash])).id;
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-02 08:00Z', 'skip')`, [e]);
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-03 08:00Z', 'move', '2026-05-03 15:00Z')`, [e]);
  const ref = randomUUID();
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-04 08:00Z', 'done', p_client_ref => $2)`, [e, ref]);
  const dup = await one(`select horsegpt.calendar_complete($1, '2026-05-04 08:00Z', 'done', p_client_ref => $2) j`, [e, ref]);
  ok(dup.j.duplicate, "offline resend not flagged");
  const r = await rows(`select occurs_at, status from horsegpt.calendar_range('2026-05-01Z', '2026-05-05Z') where event_id = $1 order by occurs_at`, [e]);
  eq(r.map((x) => [x.occurs_at.toISOString().slice(5, 16), x.status]),
    [["05-01T08:00", "open"], ["05-02T08:00", "skipped"], ["05-03T15:00", "open"], ["05-04T08:00", "done"]], "dates");
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-02 08:00Z', 'reopen')`, [e]);
  eq((await one(`select status from horsegpt.calendar_occurrences where event_id = $1 and occurs_at = '2026-05-02 08:00Z'`, [e])).status, "open", "reopen");
  await mustFail(`select horsegpt.calendar_complete($1, '2026-05-02 09:00Z', 'done')`, [e], /HG_NO_SUCH_DATE/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_occurrences`), 0, "stranger sees occurrences");
  await mustFail(`insert into horsegpt.calendar_occurrences (event_id, occurs_at) values ($1, now())`, [e], /permission denied/);
});
await check("Today, due soon, horse status and All areas: overdue first, daily chores never overdue, 21 areas listed", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, all_day) values
     ($1, 'vaccines', 'Rabies due', (current_date - 3)::timestamptz, true),
     ($1, 'farrier', 'Farrier', (current_date)::timestamptz + interval '10 hours', false),
     ($1, 'dental', 'Float', (current_date + 3)::timestamptz, true)`, [w.dash]);
  await db.query(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at, repeat_freq) values ($1, 'barn', 'Morning chores', (current_date - 5)::timestamptz + interval '6 hours', 'daily')`, [w.barn]);
  const t = await rows(`select bucket, title from horsegpt.care_today(current_date, 'UTC')`);
  eq(t[0].bucket, "overdue", "overdue first");
  eq(t.filter((x) => x.bucket === "overdue").map((x) => x.title), ["Rabies due"], "only the single item is overdue");
  eq(t.filter((x) => x.bucket === "today").map((x) => x.title).sort(), ["Farrier", "Morning chores"], "today");
  ok(t.some((x) => x.bucket === "this_week" && x.title === "Float"), "this week");
  const soon = await rows(`select title from horsegpt.care_due_soon(30)`);
  ok(!soon.some((x) => x.title === "Morning chores") && soon.some((x) => x.title === "Float"), "due soon");
  const hs = await rows(`select name, overdue, due_today from horsegpt.care_horse_status(current_date, 'UTC')`);
  eq(hs.map((x) => [x.name, x.overdue, x.due_today]), [["Dash", 1, 1], ["Rio", 0, 0]], "horse status (client horse at the barn too)");
  const ao = await rows(`select code, upcoming_30, set_up from horsegpt.areas_overview()`);
  eq(ao.length, 21, "areas");
  eq(ao.find((x) => x.code === "dental").upcoming_30, 1, "dental upcoming");
  eq(ao.find((x) => x.code === "pedigree").set_up, false, "pedigree not set up");
  await as("authenticated", w.N.id);
  eq((await rows(`select title from horsegpt.care_today(current_date, 'UTC') where bucket = 'overdue'`)).length, 0, "no-health staff sees vaccines due");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_today(current_date, 'UTC')`), 0, "stranger today");
});
await check("money: staff without the money switch see no expense or invoice; owner bills the client; client sees only own sent invoices", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ex = (await one(`insert into horsegpt.expenses (barn_id, animal_id, kind, amount_cents, vendor, billable_to_client) values ($1, $2, 'farrier', 9000, 'Sam Shoes', true) returning id`, [w.barn, w.rio])).id;
  const split = (await one(`insert into horsegpt.expenses (barn_id, kind, amount_cents) values ($1, 'feed', 10000) returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 5000), ($1, $3, 5000)`, [split, w.dash, w.rio]);
  await db.query(`insert into horsegpt.board_plans (barn_id, animal_id, client_user_id, monthly_cents) values ($1, $2, $3, 60000)`, [w.barn, w.rio, w.C.id]);
  await mustFail(`insert into horsegpt.client_invoices (barn_id, client_user_id) values ($1, $2)`, [w.barn, w.X.id], /HG_NOT_ON_TEAM/);
  await mustFail(`insert into horsegpt.client_contracts (barn_id, client_user_id, kind, title) values ($1, $2, 'waiver', 'x')`, [w.barn, w.X.id], /HG_NOT_ON_TEAM/);
  for (const who of [w.S, w.M, w.V, w.C, w.X]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.expenses`), 0, "expenses leak");
    eq(await cnt(`select count(*) n from horsegpt.expense_splits`), 0, "splits leak");
    eq(await cnt(`select count(*) n from horsegpt.board_plans`), 0, "board leak");
    eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 0, "invoice leak");
    eq(await cnt(`select count(*) n from horsegpt.money_report($1)`, [w.barn]), 0, "report leak");
    await mustFail(`insert into horsegpt.expenses (barn_id, kind, amount_cents) values ($1, 'fuel', 100)`, [w.barn], /row-level security/);
    await mustFail(`select horsegpt.board_billing_run($1)`, [w.barn], /HG_NOT_ALLOWED/);
  }
  await as("authenticated", w.S.id);
  await db.query(`insert into horsegpt.expenses (kind, amount_cents) values ('fuel', 4500)`);
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 1, "own personal expense");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 2, "owner sees barn expenses only, not staff's own");
  eq(await one(`select horsegpt.board_billing_run($1) n`, [w.barn]).then((r) => r.n), 1, "invoices made");
  eq(await one(`select horsegpt.board_billing_run($1) n`, [w.barn]).then((r) => r.n), 1, "second run reuses the draft");
  const inv = await one(`select id from horsegpt.client_invoices where client_user_id = $1`, [w.C.id]);
  const lines = await rows(`select source_kind, amount_cents from horsegpt.invoice_lines where invoice_id = $1 order by source_kind`, [inv.id]);
  eq(lines.map((l) => [l.source_kind, Number(l.amount_cents)]), [["board", 60000], ["expense", 9000]], "lines (no duplicates)");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 0, "client sees draft");
  await as("authenticated", w.O.id);
  const due = await one(`select horsegpt.invoice_send($1, current_date + 10) ev`, [inv.id]);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 1, "client sees sent invoice");
  eq(await cnt(`select count(*) n from horsegpt.invoice_lines`), 2, "client sees lines");
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where id = $1`, [due.ev]), 1, "client sees due date");
  eq((await db.query(`update horsegpt.client_invoices set status = 'paid'`)).rowCount, 0, "client marked paid");
  await mustFail(`insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'credit', -100)`, [inv.id], /row-level security/);
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where id = $1`, [due.ev]), 0, "staff sees invoice due date");
  await asOwner();
  await db.query(`update horsegpt.client_invoices set due_on = current_date - 1 where id = $1`, [inv.id]);
  await db.query(`select horsegpt.care_tick()`);
  eq((await one(`select status from horsegpt.client_invoices where id = $1`, [inv.id])).status, "overdue", "overdue");
  eq(await cnt(`select count(*) n from horsegpt.care_notifications where kind = 'invoice_overdue' and ref_id = $1`, [inv.id]), 2, "owner and client told");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.invoice_mark_paid($1)`, [inv.id]);
  const rep = await rows(`select animal_name, kind, expense_cents, income_cents from horsegpt.money_report($1)`, [w.barn]);
  ok(rep.some((r) => r.animal_name === "Rio" && r.kind === "feed" && Number(r.expense_cents) === 5000), "split by horse");
  ok(rep.some((r) => r.kind === "income_board" && Number(r.income_cents) === 60000), "income");
  await as("authenticated", w.M.id);
  await mustFail(`select horsegpt.invoice_send($1)`, [inv.id], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.invoice_mark_paid($1)`, [inv.id], /HG_NOT_ALLOWED/);
});
await check("contracts: client signs a sent contract; nobody else can write a signature; drafts hidden from the client", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  const c = (await one(`insert into horsegpt.client_contracts (barn_id, client_user_id, animal_id, kind, title, renews_on) values ($1, $2, $3, 'boarding', 'Board 2027', '2027-12-31') returning id`, [w.barn, w.C.id, w.rio])).id;
  await mustFail(`update horsegpt.client_contracts set signed_name = 'Forged', status = 'signed' where id = $1`, [c], /HG_SIGNATURE/);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_contracts`), 0, "client sees a draft");
  await mustFail(`select horsegpt.contract_sign($1, 'Casey Client')`, [c], /HG_NOT_FOUND/);
  await as("authenticated", w.M.id);
  await db.query(`update horsegpt.client_contracts set status = 'sent' where id = $1`, [c]);
  await as("authenticated", w.C.id);
  await db.query(`select horsegpt.contract_sign($1, 'Casey Client')`, [c]);
  eq((await one(`select status, signed_name from horsegpt.client_contracts where id = $1`, [c])).signed_name, "Casey Client", "signed");
  eq((await db.query(`update horsegpt.client_contracts set title = 'x'`)).rowCount, 0, "client edited contract");
  for (const who of [w.S, w.X]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.client_contracts`), 0, "contract leak");
  }
});
await check("stalls, pastures, turnout: team edits; client and stranger cannot see; a stall needs a horse at the barn", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const stall = (await one(`insert into horsegpt.barn_places (barn_id, kind, name, map_x, map_y) values ($1, 'stall', 'Stall 1', 10, 20) returning id`, [w.barn])).id;
  const pasture = (await one(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'pasture', 'North') returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.place_assignments (place_id, barn_id, animal_id) values ($1, $2, $3)`, [stall, w.barn, w.dash]);
  await db.query(`insert into horsegpt.turnout_groups (barn_id, name, place_id, days, animal_ids) values ($1, 'Geldings', $2, '{1,3,5}', $3)`, [w.barn, pasture, [w.dash, w.rio]]);
  await as("authenticated", w.X.id);
  const xh = (await one(`insert into horsegpt.animals (name) values ('Stray') returning id`)).id;
  const xb = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Other') returning id`, ["other-" + randomUUID().slice(0, 8)])).id;
  const xs = (await one(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'stall', 'X1') returning id`, [xb])).id;
  await mustFail(`insert into horsegpt.place_assignments (place_id, barn_id, animal_id) values ($1, $2, $3)`, [xs, xb, w.dash], /HG_NOT_AT_BARN/);
  await mustFail(`insert into horsegpt.turnout_groups (barn_id, name, place_id) values ($1, 'x', $2)`, [xb, stall], /HG_PLACE/);
  await mustFail(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'stall', 'Sneaky')`, [w.barn], /row-level security/);
  for (const t of ["barn_places", "place_assignments", "turnout_groups"]) eq(await cnt(`select count(*) n from horsegpt.${t} where barn_id = $1`, [w.barn]), 0, `stranger ${t}`);
  await as("authenticated", w.C.id);
  for (const t of ["barn_places", "place_assignments", "turnout_groups"]) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `client ${t}`);
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.barn_places`), 2, "staff sees places");
  eq((await db.query(`delete from horsegpt.turnout_groups`)).rowCount, 1, "staff with edit deletes");
});
await check("feed plans and the feed board: owner plans, staff tick once (offline resend ignored), strangers see nothing", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const plan = (await one(`insert into horsegpt.feed_plans (animal_id, feeding_time) values ($1, 'morning') returning id`, [w.dash])).id;
  await db.query(`insert into horsegpt.feed_items (plan_id, kind, product, amount, unit) values ($1, 'hay', 'Coastal', 2, 'flakes'), ($1, 'grain', 'Senior', 3, 'lb')`, [plan]);
  await db.query(`insert into horsegpt.feed_items (plan_id, kind, product, stops_on) values ($1, 'supplement', 'Old', current_date - 1)`, [plan]);
  const ev = await one(`select horsegpt.feed_change_create($1, 'Senior', 'Performance', current_date) id`, [w.dash]);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range(now() - interval '1 day', now() + interval '20 days') where event_id = $1`, [ev.id]), 10, "10-day switch");
  await mustFail(`select horsegpt.feed_change_create($1, 'a', 'b', current_date, 0)`, [w.dash], /HG_DAYS/);
  await as("authenticated", w.N.id);
  const ref = randomUUID();
  ok((await one(`select horsegpt.feed_tick($1, current_date, true, null, $2) t`, [plan, ref])).t, "tick");
  ok(!(await one(`select horsegpt.feed_tick($1, current_date, true, null, $2) t`, [plan, ref])).t, "second tick counted");
  const b = await rows(`select name, feeding_time, jsonb_array_length(items) n, ticked from horsegpt.feed_board($1)`, [w.barn]);
  eq(b.map((r) => [r.name, r.feeding_time, r.n, r.ticked]), [["Dash", "morning", 2, true]], "board");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.feed_plans`), 0, "stranger plans");
  eq(await cnt(`select count(*) n from horsegpt.feed_items`), 0, "stranger items");
  eq(await cnt(`select count(*) n from horsegpt.feed_ticks`), 0, "stranger ticks");
  await mustFail(`select horsegpt.feed_tick($1)`, [plan], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.feed_items (plan_id, kind, product) values ($1, 'hay', 'x')`, [plan], /row-level security/);
});
await check("daily checklists: '1 of 3 done', one-tap All done with 'something was different'; strangers cannot tick", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  const cl = (await one(`insert into horsegpt.checklists (barn_id, name, time_of_day, items) values ($1, 'Morning', 'morning', '[{"key":"feed","label":"Feed"},{"key":"water","label":"Water"},{"key":"stalls","label":"Stalls"}]') returning id`, [w.barn])).id;
  await as("authenticated", w.S.id);
  ok((await one(`select horsegpt.checklist_tick($1, 'water') t`, [cl])).t, "tick");
  let p = await one(`select done, total from horsegpt.checklist_progress($1)`, [w.barn]);
  eq([p.done, p.total], [1, 3], "progress");
  await mustFail(`select horsegpt.checklist_tick($1, 'nope')`, [cl], /HG_NOT_FOUND/);
  eq((await one(`select horsegpt.checklist_all_done($1, current_date, 'Blue left hay', true) n`, [cl])).n, 2, "all done adds the rest");
  p = await one(`select done, something_different from horsegpt.checklist_progress($1)`, [w.barn]);
  eq([p.done, p.something_different], [3, true], "after all done");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.checklists`), 0, "stranger lists");
  eq(await cnt(`select count(*) n from horsegpt.checklist_ticks`), 0, "stranger ticks");
  await mustFail(`insert into horsegpt.checklist_ticks (checklist_id, item_key, on_date) values ($1, 'feed', current_date + 1)`, [cl], /row-level security/);
  await mustFail(`select horsegpt.checklist_all_done($1)`, [cl], /HG_NOT_FOUND/);
  eq(await cnt(`select count(*) n from horsegpt.checklist_progress($1)`, [w.barn]), 0, "stranger progress");
  await db.query(`insert into horsegpt.checklists (name, items) values ('My own', '[]')`);
  eq(await cnt(`select count(*) n from horsegpt.checklists`), 1, "personal list");
});

await finish();
