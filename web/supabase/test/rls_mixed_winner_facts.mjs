// The repair of saved barrel winners that mix divisions: what it rests, what it leaves, and that its undo puts back exactly those.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_mixed_winner_facts.mjs
import { readFileSync } from "node:fs";
import { check, db, finish } from "./harness/rls-harness.mjs";
import { expect, one, rows } from "./harness/research_memory-helpers.mjs";

const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const REPAIR = file("../migrations/20261224219400_horsegpt_mixed_winner_facts.sql");
const UNDO = file("../undo/UNDO_20261224219400_horsegpt_mixed_winner_facts.sql");
const BARREL = "/results/event/barrel/sample-1";

const save = async (field, value, path = BARREL) => (await one(
  "select fact_id from horsegpt.svc_fact_record_db('event', 'Sample Repair Futurity 2026', $1, $2, null, null, null, null, 3::smallint, 'final_result', $3, null)", [field, value, path])).fact_id;
const status = async (id) => (await one("select status from horsegpt.known_facts where id = $1", [id])).status;
const seed = async () => ({
  mixed: await save("open_place_1", "Sample A / Rider A (14.486 sec, $830); Sample B / Rider B (13.979 sec, $996)"),
  three: await save("youth_place_1", "Sample A (14.486 sec); Sample B (14.486 sec, $9); Sample C (15.1 sec)"),
  tie: await save("open_place_2", "Sample C / Rider C (14.500 sec, $50); Sample D / Rider D (14.5 sec, $50)"),
  noTimes: await save("open_place_3", "Sample E / Rider E; Sample F / Rider F"),
  oneTime: await save("senior_place_1", "Sample E (16.575 sec, $150); Sample F ($81)"),
  single: await save("senior_place_2", "Sample G / Rider G (14.9 sec)"),
  roping: await save("team_roping_place_1", "Sample H (4.6 sec); Sample I (4.9 sec)", "/results/event/prca/sample-2"),
});

await check("winners with different times in one place are rested; ties, untimed lines and other sports are left alone", async () => {
  const f = await seed();
  await db.query(REPAIR);
  for (const k of ["mixed", "three"]) expect(await status(f[k]) === "retired", `${k} was left standing`);
  for (const k of ["tie", "noTimes", "oneTime", "single", "roping"]) expect(await status(f[k]) === "official", `${k} was rested`);
  expect((await one("select value from horsegpt.known_facts where id = $1", [f.mixed])).value.includes("Sample B"), "the value was changed");
});

await check("the right winners save cleanly afterwards, and the old mix can't come back", async () => {
  await seed();
  await db.query(REPAIR);
  const fresh = await save("open_1d_place_1", "Sample B / Rider B (13.979 sec, $996)");
  expect(await status(fresh) === "official", "the 1D winner wasn't saved");
  const again = await save("open_place_1", "Sample A / Rider A (14.486 sec, $830); Sample B / Rider B (13.979 sec, $996)");
  expect(await status(again) === "retired", "the old mix came back");
});

await check("the undo puts back exactly the facts the repair rested, and running each twice changes nothing more", async () => {
  const f = await seed();
  await db.query("update horsegpt.known_facts set status = 'retired' where id = $1", [f.single]);
  const before = await rows("select id, status from horsegpt.known_facts order by id");
  await db.query(REPAIR); await db.query(REPAIR); await db.query(UNDO); await db.query(UNDO);
  expect(JSON.stringify(await rows("select id, status from horsegpt.known_facts order by id")) === JSON.stringify(before), "not the same as before");
});

await check("the undo leaves a fact that someone changed after the repair", async () => {
  const f = await seed();
  await db.query(REPAIR);
  await db.query("update horsegpt.known_facts set status = 'official' where id = $1", [f.three]);
  await db.query("select set_config('horsegpt.fact_reason', 'an admin rested it', true)");
  await db.query("update horsegpt.known_facts set status = 'retired' where id = $1", [f.three]);
  await db.query(UNDO);
  expect(await status(f.three) === "retired" && await status(f.mixed) === "official", "the later decision was overwritten");
});

await finish();
