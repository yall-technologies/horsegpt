// My Horses, second half, beside Horse Health, Messages and Directory (20261227000900): one merge and one download hold every app's part.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_joined.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, expect, horse, member, n, one } from "./harness/screen_gaps-helpers.mjs";

const HOMES = ["horse_papers", "stablebook_dna_orders", "health_watches", "care_record_history", "horse_milestones"];
// Moving a health record writes a change line of its own (Horse Health does this without this app too), so only the planted change is counted.
const on = async (h) => { await asOwner(); const out = []; for (const t of HOMES) out.push(await n(`select count(*) n from horsegpt.${t} where animal_id = $1${t === "care_record_history" ? " and before = '{\"title\": \"Older words\"}'" : ""}`, [h])); return out.join(); };
const download = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() v`)).v; };

/** A horse with one line in each app: papers, a DNA test asked for, a fever watch, a health record with a change behind it, and a milestone. */
async function full(owner) {
  const h = await horse(owner);
  await db.query(`update horsegpt.animals set sex = 'mare', color = 'Bay', foal_year = 2019, sire = 'Sample Sire', dam = 'Sample Dam' where id = $1`, [h]);
  await as("authenticated", owner);
  await db.query(`select horsegpt.horse_papers_make($1, 'none')`, [h]);
  await db.query(`select horsegpt.horse_dna_ask($1, 'sample_lab')`, [h]);
  await asOwner();
  await db.query(`insert into horsegpt.health_watches (animal_id, starts_on, ends_on, checks_a_day, created_by) values ($1, current_date, current_date + 14, 2, $2)`, [h, owner]);
  const { id } = await one(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, created_by) values ($1, 'travel', 'coggins', current_date, 'Sample test', $2) returning id`, [h, owner]);
  await db.query(`insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, before, written_by, changed_by) values ($1, $2, 'travel', 'changed', '{"title": "Older words"}', $3, $3)`, [id, h, owner]);
  await db.query(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, current_date, 'other', 'First win', $2)`, [h, owner]);
  return h;
}
async function lab() {
  const boss = await admin();
  await asOwner(); await db.query(`update horsegpt.system_settings set value = 'true'::jsonb where key = 'horse_dna_orders_on'`);
  await as("authenticated", boss); await db.query(`select horsegpt.admin_dna_price('sample_lab', 'Sample Lab', 4500, true, 'Testing it')`);
}

await check("two copies put together: papers and tests go along with the health records, and all come back when it is taken apart", async () => {
  await lab(); const o = await member(); const kept = await horse(o), copy = await full(o);
  const before = await on(copy); expect(before === "1,1,1,1,1", `the copy starts with ${before}`);
  await as("authenticated", o); const { id } = await one(`select horsegpt.horse_merge($1, $2) ->> 'id' as id`, [kept, copy]);
  expect(await on(kept) === "1,1,1,1,1" && await on(copy) === "0,0,0,0,0", `after: ${await on(kept)} and ${await on(copy)}`);
  await as("authenticated", o); await db.query(`select horsegpt.horse_unmerge($1)`, [id]);
  expect(await on(kept) === "0,0,0,0,0" && await on(copy) === "1,1,1,1,1", `taken apart: ${await on(kept)} and ${await on(copy)}`);
});

await check("every place in the merge list has its own number", async () => {
  await asOwner();
  const { prosrc } = await one(`select prosrc from pg_proc where oid = 'horsegpt.horse_merge_lines(uuid)'::regprocedure`);
  const places = [...prosrc.matchAll(/select (\d+), '/g)].map((m) => m[1]);
  expect(places.length > 40 && new Set(places).size === places.length, `places: ${places.join()}`);
});

await check("one download holds the papers, the tests and the health part, and a stranger's holds none of it", async () => {
  await lab(); const o = await member(), x = await member(); await full(o);
  const parts = (v) => [v.horse_papers, v.dna_requests, v.health_watches, v.health_record_changes, v.horse_milestones].map((p) => p.length).join();
  expect(parts(await download(o)) === "1,1,1,1,1", "the owner's download misses a part");
  expect(parts(await download(x)) === "0,0,0,0,0", "a stranger's download holds something");
  await as("authenticated", o); await mustFail(`select horsegpt.my_horses_my_data()`, [], /permission denied/);
});

await check("a sold horse: the seller keeps the papers they made, and the buyer's download has none of them", async () => {
  await lab(); const o = await member(), b = await member(); const h = await full(o);
  await as("authenticated", o); const { id } = await one(`select transfer_id id from horsegpt.animal_transfer_offer($1, $2)`, [h, b]);
  await as("authenticated", b); await db.query(`select horsegpt.animal_transfer_respond($1, true)`, [id]);
  const mine = await download(o), theirs = await download(b);
  expect(mine.horse_papers.length === 1 && mine.dna_requests.length === 1, "the seller lost what they made");
  expect(theirs.horses.length === 1 && theirs.horse_papers.length === 0 && theirs.dna_requests.length === 0, "the buyer got the seller's papers");
});
await finish();
