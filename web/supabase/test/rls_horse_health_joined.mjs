// Horse Health with My Horses (20261226169900): the papers on a horse's card, and health rows when two copies of a horse are put together.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_health_joined.mjs
import { check, db, finish } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, world } from "./harness/barn_care-helpers.mjs";
import { add, audience, enter, server } from "./harness/horse-health-helpers.mjs";

const paper = async (w, kind, ago, extra = {}) => { await enter(w.O); return (await one(
  "insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, details, only_me, expires_on) values ($1, 'travel', $2, current_date - $3::int, $4, $5, $6) returning id",
  [w.dash, kind, ago, extra.result ? { result: extra.result } : {}, extra.onlyMe ?? false, extra.until ?? null])).id; };

await check("a horse's card shows a good Coggins and the newest certificate, and none the owner keeps", async () => {
  const w = await world(); await enter(w.O);
  const { t } = await one("select horsegpt.horse_card_make($1, 'Sample show', '{papers}', '{}', null, current_date + 5) t", [w.dash]);
  const shown = async () => { await server(); return (await one("select horsegpt.horse_card_open($1, false) -> 'papers' p", [t])).p.map((p) => p.kind); };
  eq(await shown(), [], "none");
  await paper(w, "coggins", 60, { result: "Negative" }); await paper(w, "health_certificate", 20);
  eq(await shown(), ["coggins", "health_certificate"], "both");
  await paper(w, "coggins", 9, { result: "Waiting on the lab" }); eq(await shown(), ["health_certificate"], "at the lab: the older negative doesn't stand in for it");
  const bad = await paper(w, "coggins", 3, { result: "Positive" }); eq(await shown(), ["health_certificate"], "positive");
  await enter(w.O); await db.query("delete from horsegpt.care_records where id = $1", [bad]);
  await paper(w, "coggins", 2, { result: "Negative", onlyMe: true }); eq(await shown(), ["health_certificate"], "kept by the owner");
  await enter(w.O); await db.query("update horsegpt.care_records set only_me = true where animal_id = $1", [w.dash]); eq(await shown(), [], "all kept");
});

await check("two copies put together: links, asks, watches and old words go along, and come back", async () => {
  const w = await world(); await enter(w.O);
  const make = async () => (await one("insert into horsegpt.animals (owner_id, name, sex) values ($1, 'Sample Copy', 'mare') returning id", [w.O.id])).id;
  const kept = await make(), copy = await make();
  await enter(w.O); await db.query("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [copy, `${w.O.id}/care-share/m.csv`]);
  await asOwner();
  await db.query("insert into horsegpt.health_asks (animal_id, asker_id, why) values ($1, $2, 'vet')", [copy, w.X.id]);
  await db.query("insert into horsegpt.health_watches (animal_id, starts_on, ends_on, checks_a_day, created_by) values ($1, current_date, current_date + 14, 2, $2)", [copy, w.O.id]);
  await db.query("insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, before, written_by) values (gen_random_uuid(), $1, 'health', 'removed', '{}', $2)", [copy, w.O.id]);
  const on = async (id) => { await asOwner(); const n = []; for (const t of ["health_shares", "health_asks", "health_watches", "care_record_history"]) n.push(await cnt(`select count(*) n from horsegpt.${t} where animal_id = $1`, [id])); return n; };
  await enter(w.O); const { r } = await one("select horsegpt.horse_merge($1, $2) r", [kept, copy]);
  eq([await on(kept), await on(copy)], [[1, 1, 1, 1], [0, 0, 0, 0]], "moved");
  await enter(w.O); await db.query("select horsegpt.horse_unmerge($1)", [r.id]);
  eq([await on(kept), await on(copy)], [[0, 0, 0, 0], [1, 1, 1, 1]], "back");
});

await check("a horse's card shows no paper from a group the owner keeps", async () => {
  const w = await world();
  await enter(w.O);
  await add(w.dash, "coggins", "travel", { details: { result: "Negative" } }); await add(w.dash, "health_certificate", "travel");
  const shown = async () => { await server(); return (await one("select horsegpt.horse_card_papers($1) p", [w.dash])).p.map((x) => x.kind); };
  eq(await shown(), ["coggins", "health_certificate"], "open");
  await audience(w, "papers", "owner"); eq(await shown(), [], "kept");
});

await finish();
