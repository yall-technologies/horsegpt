// Two people give one horse the same medicine without signal: both records stay, everyone is told, nothing is saved twice.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, rows, one, cnt, eq, ok, world } from "./harness/barn_care-helpers.mjs";

const HOUR = 3_600_000;
const ago = (h) => new Date(Date.now() - h * HOUR).toISOString();
const plan = async (w, every = 24, drug = "Bute", start = 30) => {
  await as("authenticated", w.O.id);
  const j = (await one(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => $2, p_starts_at => $3, p_doses => 10, p_every_hours => $4) j`, [w.dash, drug, ago(start), every])).j;
  return { ev: j.event_id, slots: (await rows(`select original_at at from horsegpt.calendar_range(now() - interval '40 hours', now() + interval '9 days') where event_id = $1 order by 1`, [j.event_id])).map((r) => r.at) };
};
const give = async (who, p, slot, h, { by = "Sample", ref = randomUUID(), drug = "Bute" } = {}) => {
  await as("authenticated", who);
  return (await one(`select horsegpt.calendar_complete(p_event => $1, p_occurs_at => $2, p_details => $3, p_client_ref => $4) j`, [p.ev, p.slots[slot], { drug, given_by: by, given_at: ago(h) }, ref])).j;
};
const doubles = async (w) => rows(`select * from horsegpt.dose_doubles($1)`, [[w.dash]]);

await check("the vet and the barn manager both give dose 1: two records, one warning, the first giver stays on the calendar", async () => {
  const w = await world(), p = await plan(w);
  const a = await give(w.O.id, p, 0, 5, { by: "Vet" });
  ok(!a.double, "one dose is not a warning");
  const b = await give(w.S.id, p, 0, 4, { by: "Manager" });
  eq([b.double.first_by, b.double.second_by, b.double.drug], ["Vet", "Manager", "Bute"], "warning");
  eq(await cnt(`select count(*) n from horsegpt.care_records where kind = 'medication_dose' and animal_id = $1`, [w.dash]), 2, "both kept");
  eq((await doubles(w)).length, 1, "staff see it");
  await as("authenticated", w.O.id);
  eq((await doubles(w)).length, 1, "the owner sees it");
  await asOwner();
  eq((await one(`select done_by from horsegpt.calendar_occurrences where event_id = $1`, [p.ev])).done_by, w.O.id, "first giver kept");
  eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'double_dose'`, [w.O.id]), 1, "owner told once");
  eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'double_dose'`, [w.S.id]), 0, "not the one who saved it");
});

await check("a dose that arrives late but was given first still warns, and names who was first", async () => {
  const w = await world(), p = await plan(w);
  await give(w.O.id, p, 0, 2, { by: "Second" });
  const r = await give(w.S.id, p, 0, 6, { by: "First" });
  eq([r.double.first_by, r.double.second_by], ["First", "Second"], "order given, not order sent");
});

await check("the same send twice saves one record, also when someone else had already given that dose", async () => {
  const w = await world(), p = await plan(w), ref = randomUUID();
  await give(w.O.id, p, 0, 5);
  await give(w.S.id, p, 0, 4, { ref });
  ok((await give(w.S.id, p, 0, 4, { ref })).duplicate, "second send is a repeat");
  eq(await cnt(`select count(*) n from horsegpt.care_records where kind = 'medication_dose' and animal_id = $1`, [w.dash]), 2, "two, not three");
});

await check("a dose sent a day later goes on the day it was given; a made-up time falls back to today", async () => {
  const w = await world(), p = await plan(w);
  const a = await give(w.O.id, p, 0, 26);
  eq((await one(`select occurred_on::text d from horsegpt.care_records where id = $1`, [a.record_id])).d, ago(26).slice(0, 10), "day given");
  await as("authenticated", w.O.id);
  const b = (await one(`select horsegpt.calendar_complete(p_event => $1, p_occurs_at => $2, p_details => '{"given_at":"not a time"}') j`, [p.ev, p.slots[1]])).j;
  eq((await one(`select occurred_on = (now() at time zone 'UTC')::date t from horsegpt.care_records where id = $1`, [b.record_id])).t, true, "today");
});

await check("doses the right time apart, or another medicine, never warn; too soon does, by the Admin setting", async () => {
  const w = await world(), p = await plan(w), q = await plan(w, 24, "Banamine");
  await give(w.O.id, p, 0, 25);
  ok(!(await give(w.O.id, q, 0, 24, { drug: "Banamine" })).double, "another medicine");
  ok(!(await give(w.O.id, p, 1, 1)).double, "a day apart");
  ok((await give(w.S.id, p, 2, 0)).double, "an hour apart");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '0' where key = 'double_dose_gap_percent'`);
  eq((await doubles(w)).length, 0, "0 warns only for the same planned dose");
});

await check("a skip saved without signal never hides a given dose", async () => {
  const w = await world(), p = await plan(w);
  await give(w.O.id, p, 0, 3);
  await as("authenticated", w.S.id);
  const r = (await one(`select horsegpt.calendar_complete(p_event => $1, p_occurs_at => $2, p_action => 'skip') j`, [p.ev, p.slots[0]])).j;
  eq([r.status, r.already_given], ["done", true], "still given");
  await asOwner();
  eq((await one(`select status from horsegpt.calendar_occurrences where event_id = $1`, [p.ev])).status, "done", "calendar");
});

await check("saying what happened clears the warning; people without health access or the horse see nothing", async () => {
  const w = await world(), p = await plan(w);
  await give(w.O.id, p, 0, 5);
  const d = (await give(w.S.id, p, 0, 4)).double;
  for (const who of [w.N.id, w.X.id]) { await as("authenticated", who); eq((await doubles(w)).length, 0, "hidden"); await mustFail(`select horsegpt.care_record_patch($1, '{"dose_check":"once"}')`, [d.record_id]); }
  await as("authenticated", w.S.id);
  await db.query(`select horsegpt.care_record_patch($1, '{"dose_check":"twice"}')`, [d.record_id]);
  eq((await doubles(w)).length, 0, "cleared");
  await as("anon", null);
  await mustFail(`select * from horsegpt.dose_doubles($1)`, [[w.dash]]);
});

await finish();
