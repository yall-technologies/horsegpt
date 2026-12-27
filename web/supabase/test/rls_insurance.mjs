// StableCover: who can keep and read a policy, the clock a care record starts, the "Insured" line, and the value check.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows, world } from "./harness/barn_care-helpers.mjs";

const DAY = "2099-01-01";
const policy = async (o, id = null) => (await one(`select horsegpt.cover_policy_save($1, $2) id`, [id, JSON.stringify({ kind_key: "mortality", company: "Sample Mutual", ends_on: DAY, ...o })])).id;
const set = async (table, key, value) => { await asOwner(); await db.query(`update horsegpt.${table} set ${table === "feature_flags" ? "enabled" : "value"} = $2 where key = $1`, [key, table === "feature_flags" ? value : JSON.stringify(value)]); };
const care = async (animal, title, o = {}) => (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, title, details, occurred_on) values ($1, 'health', 'vet_visit', $2, $3, current_date - $4::int) returning id`,
  [animal, title, JSON.stringify(o.details ?? {}), o.back ?? 0])).id;
const clocks = () => rows(`select what, due_at > now() ahead, round(extract(epoch from due_at - started_at) / 3600)::int hours, care_record_id from horsegpt.stablecover_clocks order by created_at`);

await check("a policy keeps its kind, notice hours and cover lines, and only its own people read or change it", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await policy({ animal_id: w.dash, kind_key: "theft", notice_hours: 12, covers: [{ key: "necropsy", limit_cents: 50000 }, { key: "tack", note: "Two saddles" }] });
  eq(await one(`select kind, kind_key, notice_hours from horsegpt.stablecover_policies where id = $1`, [p]), { kind: "other", kind_key: "theft", notice_hours: 12 }, "saved");
  eq((await rows(`select cover_key from horsegpt.stablecover_covers where policy_id = $1 order by position`, [p])).map((r) => r.cover_key), ["necropsy", "tack"], "cover lines in order");
  await policy({ animal_id: w.dash, covers: [{ key: "burial" }] }, p);
  eq((await rows(`select cover_key from horsegpt.stablecover_covers where policy_id = $1`, [p])).map((r) => r.cover_key), ["burial"], "a save replaces them");
  await mustFail(`select horsegpt.cover_policy_save(null, '{"kind_key":"spaceship"}')`, [], /HG_BAD_KIND/);
  await mustFail(`select horsegpt.cover_policy_save(null, '{"kind_key":"farm","covers":[{"key":"spaceship"}]}')`, [], /HG_BAD_COVER/);
  await mustFail(`select horsegpt.cover_policy_save(null, $1)`, [JSON.stringify({ kind_key: "farm", agent_page_id: w.barn })], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.cover_policy_save(null, $1)`, [JSON.stringify({ kind_key: "farm", paper_upload_id: w.dash })], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.stablecover_covers (policy_id, cover_key) values ($1, 'tack')`, [p], /permission denied/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select (select count(*) from horsegpt.stablecover_covers) + (select count(*) from horsegpt.stablecover_policies) n`), 0, "a stranger reads nothing");
  await mustFail(`select horsegpt.cover_policy_save($1, '{"kind_key":"farm"}')`, [p], /HG_NOT_FOUND/);
  await as("anon");
  await mustFail(`select horsegpt.cover_policy_save(null, '{"kind_key":"farm"}')`, [], /permission denied/);
});

await check("a barn's policy is for the people who handle its money, not for the rest of the crew", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await policy({ barn_id: w.barn, animal_id: w.dash, covers: [{ key: "tack" }] });
  await as("authenticated", w.S.id);
  eq(await cnt(`select (select count(*) from horsegpt.stablecover_covers) + (select count(*) from horsegpt.stablecover_policies) n`), 0, "staff without money access read nothing");
});

await check("a care record with a claim word starts one clock, with a reminder and a notice", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await policy({ animal_id: w.dash, notice_hours: 12 });
  await policy({ animal_id: w.dash, kind_key: "trailer" });
  const r = await care(w.dash, "Vet visit", { details: { findings: "Mild COLIC, tubed" } });
  eq(await clocks(), [{ what: "Colic", ahead: true, hours: 12, care_record_id: r }], "one clock, on the policy whose kind has one");
  await db.query(`update horsegpt.care_records set title = 'Colic again' where id = $1`, [r]);
  await care(w.dash, "Still colic");
  eq((await clocks()).length, 1, "the same trouble doesn't start a second one");
  eq(await cnt(`select count(*) n from horsegpt.calendar_events e join horsegpt.event_reminders m on m.event_id = e.id where e.source_table = 'stablecover_clocks' and e.status = 'open'`), 1, "on the calendar with a reminder");
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'insurance_clock'`, [w.O.id]), 1, "one notice");
});

await check("nothing starts for other words, old history, an ended policy, a switched-off clock, or a horse with no policy", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await policy({ animal_id: w.dash });
  await care(w.dash, "Colicky foal book ordered");
  await care(w.dash, "Colic", { back: 30 });
  eq((await clocks()).length, 0, "whole words and recent days only");
  await set("feature_flags", "insurance_clock", false);
  await as("authenticated", w.O.id);
  await care(w.dash, "Colic");
  await mustFail(`select horsegpt.cover_clock_start((select id from horsegpt.stablecover_policies), 'Colic')`, [], /HG_OFF/);
  await set("feature_flags", "insurance_clock", true);
  await db.query(`update horsegpt.stablecover_policies set ends_on = current_date - 1`);
  await as("authenticated", w.O.id);
  await care(w.dash, "Surgery");
  eq((await clocks()).length, 0, "still none");
});

await check("a stranger's policy on a horse learns nothing from its care, and can't call it insured", async () => {
  const w = await world();
  await as("authenticated", w.O.id); await db.query(`update horsegpt.animals set visibility = 'members' where id = $1`, [w.dash]);
  await as("authenticated", w.X.id);
  await policy({ animal_id: w.dash, show_insured: true });
  eq((await one(`select horsegpt.horse_insured($1) y`, [w.dash])).y, false, "no line on somebody else's horse");
  await as("authenticated", w.O.id);
  await care(w.dash, "Colic surgery");
  await as("authenticated", w.X.id);
  eq((await clocks()).length, 0, "no clock tells them");
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.stablecover_clocks`), 0, "none was made");
});

await check("a care record saves even when the clock's settings are broken", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await policy({ animal_id: w.dash });
  await set("system_settings", "insurance_clock_words", "((; colic[; \\");
  await as("authenticated", w.O.id);
  await care(w.dash, "Colic");
  eq(await cnt(`select count(*) n from horsegpt.care_records where title = 'Colic'`), 1, "saved");
});

await check("the notice time comes from the policy, then its company, then the usual hours", async () => {
  const w = await world();
  await set("system_settings", "insurance_carriers", "Other Co=5; Sample Mutual=48");
  await as("authenticated", w.O.id);
  const p = await policy({}), q = await policy({ company: "Nobody Listed" });
  for (const x of [p, q]) await db.query(`select horsegpt.cover_clock_start($1, 'Trailer wreck')`, [x]);
  eq((await clocks()).map((c) => c.hours).sort((a, b) => a - b), [24, 48], "company, then usual");
  await mustFail(`select horsegpt.cover_clock_start($1, 'x', now() + interval '1 day')`, [p], /HG_BAD_TIME/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.cover_clock_start($1, 'x')`, [p], /HG_NOT_FOUND/);
});

await check("Insured shows to people who can open the horse, only when ticked, running and switched on", async () => {
  const w = await world();
  await as("authenticated", w.O.id); await db.query(`update horsegpt.animals set visibility = 'members' where id = $1`, [w.dash]);
  const said = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.horse_insured($1) y`, [w.dash])).y; };
  await as("authenticated", w.O.id);
  const p = await policy({ animal_id: w.dash, show_insured: true });
  eq(await said(w.X.id), true, "a member sees it");
  eq(await cnt(`select count(*) n from horsegpt.stablecover_policies`), 0, "and nothing of the policy");
  await as("authenticated", w.O.id); await policy({ animal_id: w.dash, show_insured: false }, p);
  eq(await said(w.X.id), false, "unticked");
  await as("authenticated", w.O.id); await policy({ animal_id: w.dash, show_insured: true, ends_on: "2020-01-01" }, p);
  eq(await said(w.X.id), false, "ended");
  await as("authenticated", w.O.id); await policy({ animal_id: w.dash, show_insured: true }, p);
  await set("feature_flags", "insurance_badge", false);
  eq(await said(w.X.id), false, "switched off");
  await set("feature_flags", "insurance_badge", true);
  await as("authenticated", w.O.id); await db.query(`update horsegpt.animals set visibility = 'private' where id = $1`, [w.dash]);
  eq(await said(w.X.id), false, "a private horse says nothing");
  // A barn owner may edit a client's horse, but only its owner can have it called insured.
  await as("authenticated", w.O.id); await policy({ animal_id: w.rio, barn_id: w.barn, show_insured: true });
  await as("authenticated", w.C.id);
  eq((await one(`select horsegpt.horse_insured($1) y`, [w.rio])).y, false, "a barn can't call a client's horse insured");
  await policy({ animal_id: w.rio, show_insured: true });
  eq((await one(`select horsegpt.horse_insured($1) y`, [w.rio])).y, true, "its owner can");
});

await check("the value check counts sold horses of the same breed and sex", async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.animals set breed = 'Quarter Horse' where id = $1`, [w.dash]);
  for (const [name, breed, sex, cents] of [["A", "quarter horse", "gelding", 1000000], ["B", "Quarter Horse", "gelding", 2000000], ["C", "Quarter Horse", "gelding", 3000000], ["D", "Quarter Horse", "mare", 9900000], ["E", "Paint", "gelding", 9900000]]) {
    const a = (await one(`insert into horsegpt.animals (name, breed, sex, visibility, owner_id) values ($1, $2, $3, 'members', $4) returning id`, [`SAMPLE ${name}`, breed, sex, w.O.id])).id;
    await db.query(`insert into horsegpt.sale_results (sale_name, sale_date, animal_id, horse_name, price_cents) values ('Sample Sale', current_date - 30, $1, $2, $3)`, [a, `SAMPLE ${name}`, cents]);
  }
  await as("authenticated", w.O.id);
  const v = await one(`select * from horsegpt.cover_sales_like($1, 3)`, [w.dash]);
  eq([v.sales, Number(v.low_cents), Number(v.middle_cents), Number(v.high_cents), v.own_cents], [3, 1500000, 2000000, 2500000, null], "three sales");
});

await finish();
