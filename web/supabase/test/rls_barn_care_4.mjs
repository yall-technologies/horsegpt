// Barn and horse care: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_care_4.mjs
// Part 4 of 4.
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, rows, one, cnt, eq, ok, world } from "./harness/barn_care-helpers.mjs";

await check("care files bucket: horse paths follow care access by area, barn paths the team, user paths the owner", async () => {
  const w = await world();
  const ins = (name) => db.query(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [name]);
  await as("authenticated", w.S.id);
  await ins(`horse/${w.dash}/health/xray-1.jpg`);
  await ins(`barn/${w.barn}/tack/saddle.jpg`);
  await as("authenticated", w.N.id);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [`horse/${w.dash}/health/x.jpg`], /row-level security/);
  await ins(`horse/${w.dash}/feed/label.jpg`);
  eq(await cnt(`select count(*) n from storage.objects where bucket_id = 'care-files'`), 2, "no-health staff sees x-ray");
  await as("authenticated", w.V.id);
  eq(await cnt(`select count(*) n from storage.objects where bucket_id = 'care-files'`), 2, "vet sees Dash files only");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from storage.objects where bucket_id = 'care-files'`), 0, "stranger sees files");
  await mustFail(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [`user/${w.O.id}/a.pdf`], /row-level security/);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [`horse/not-a-uuid/health/a.pdf`], /row-level security/);
  await ins(`user/${w.X.id}/coggins.pdf`);
  await asOwner();
  ok(!(await one(`select public from storage.buckets where id = 'care-files'`)).public, "bucket is public");
});
await check("reports: care report, breeding report, client owner view and pros list give only what the person may see", async () => {
  const w = await world();
  await as("authenticated", w.C.id);
  await db.query(`update horsegpt.animals set sex = 'mare' where id = $1`, [w.rio]);
  await db.query(`select horsegpt.care_record_add(p_animal => $1, p_area => 'breeding', p_kind => 'breeding', p_occurred_on => '2026-04-10',
     p_details => '{"stallion_name":"SAMPLE RUSTY DRIFTER","method":"frozen","station":"Sample Station"}')`, [w.rio]);
  await as("authenticated", w.S.id);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, title) values ($1, 'clients', 'owner_update', 'Friday photo')`, [w.rio]);
  const br = await rows(`select stallion_name, method from horsegpt.breeding_report($1, 2026)`, [w.rio]);
  eq(br.map((r) => [r.stallion_name, r.method]), [["SAMPLE RUSTY DRIFTER", "frozen"]], "breeding report");
  eq((await rows(`select area_name from horsegpt.care_report($1) order by area_name`, [w.rio])).map((r) => r.area_name),
    ["Boarders and clients", "Breeding and foaling"], "care report");
  await as("authenticated", w.C.id);
  const ch = await one(`select name, barn_name, jsonb_array_length(recent) n from horsegpt.my_client_horses()`);
  eq([ch.name, ch.barn_name, ch.n], ["Rio", "Cedar Draw", 2], "client view");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_report($1)`, [w.rio]), 0, "stranger report");
  eq(await cnt(`select count(*) n from horsegpt.breeding_report($1)`, [w.rio]), 0, "stranger breeding report");
});
await check("sales leads: owner and managers only; staff and strangers see nothing", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  await db.query(`insert into horsegpt.sales_leads (barn_id, animal_id, buyer_name, buyer_phone, status) values ($1, $2, 'Pat Buyer', '555-777-8888', 'visit')`, [w.barn, w.dash]);
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.sales_leads`), 1, "owner sees lead");
  for (const who of [w.S, w.C, w.X]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.sales_leads`), 0, "lead leak");
    await mustFail(`insert into horsegpt.sales_leads (barn_id, buyer_name) values ($1, 'x')`, [w.barn], /row-level security/);
  }
});

await finish();
