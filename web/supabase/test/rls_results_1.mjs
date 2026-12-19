// StatBook (Results and standings), part 1: public by default (Kinnon, Dec 19). Runs, event pages and goals start
// Public from the Admin default; entry fees and money goals start Only me; visitors read Public runs only while the
// visitors_results switch is on, and never the fee, proof file or notes. Each check rolls back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_1.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, n, expect, member, admin, horse } from "./harness/horses_results-helpers.mjs";

const run = async (uid, extra = {}) => {
  await as("authenticated", uid);
  const r = await one(
    `insert into horsegpt.app_runs (animal_id, event_name, run_on, time_seconds, money_cents, entry_fee_cents, notes${extra.audience ? ", audience" : ""})
     values ($1, 'SAMPLE WINTER SERIES', current_date, 15.234, 45000, 6000, 'sample note'${extra.audience ? ", $2" : ""}) returning id, audience, visibility`,
    extra.audience ? [extra.animal ?? null, extra.audience] : [extra.animal ?? null]);
  await asOwner();
  return r;
};
const publicHorse = async (uid) => {
  const id = await horse(uid, { name: "SAMPLE OPEN RANGE" });
  await db.query(`update horsegpt.animals set audience = 'public' where id = $1`, [id]);
  return id;
};
const flag = (key, on) => db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);

await check("a new run saves as Public (Admin default starts Public), old column shows members", async () => {
  const O = await member();
  const r = await run(O);
  expect(r.audience === "public" && r.visibility === "members", `got ${r.audience}/${r.visibility}`);
});

await check("Admin default for runs is data: set to Members, the next run saves as Members; logged", async () => {
  const A = await admin(), O = await member();
  await as("authenticated", A);
  await db.query(`select horsegpt.admin_set_result_audience_default('run', 'members', 'sample test change')`);
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.audit_log where target_id = 'run' and action like 'results.%'`) >= 1, "not logged");
  expect((await run(O)).audience === "members", "default did not follow the Admin setting");
});

await check("a non-admin can't change the Admin default", async () => {
  const O = await member();
  await as("authenticated", O);
  await mustFail(`select horsegpt.admin_set_result_audience_default('run', 'owner', 'sample')`, [], /admin/i);
});

await check("a visitor reads a Public run on a Public horse; not the fee, the proof or the notes", async () => {
  const O = await member();
  const r = await run(O, { animal: await publicHorse(O) });
  await as("anon", null);
  expect(await n(`select count(*) n from horsegpt.app_runs where id = $1`, [r.id]) === 1, "visitor can't see the Public run");
  await mustFail(`select entry_fee_cents from horsegpt.app_runs where id = $1`, [r.id], /permission denied/);
  await mustFail(`select notes from horsegpt.app_runs where id = $1`, [r.id], /permission denied/);
  await mustFail(`select proof_path from horsegpt.app_runs where id = $1`, [r.id], /permission denied/);
});

await check("visitors see no runs when the visitors_results switch is off", async () => {
  const O = await member();
  const r = await run(O, { animal: await publicHorse(O) });
  await flag("visitors_results", false);
  await as("anon", null);
  expect(await n(`select count(*) n from horsegpt.app_runs where id = $1`, [r.id]) === 0, "switch off but visitor still reads");
});

await check("a visitor can't read a Members, Team or Only me run", async () => {
  const O = await member();
  const h = await publicHorse(O);
  const ids = [];
  for (const audience of ["members", "team", "owner"]) ids.push((await run(O, { animal: h, audience })).id);
  await as("anon", null);
  expect(await n(`select count(*) n from horsegpt.app_runs where id = any($1)`, [ids]) === 0, "visitor read a closed run");
});

await check("a Public run on a horse its owner keeps Members stays off the open web", async () => {
  const O = await member();
  const h = await horse(O, { name: "SAMPLE QUIET MARE" });
  await db.query(`update horsegpt.animals set audience = 'members' where id = $1`, [h]);
  const r = await run(O, { animal: h });
  await as("anon", null);
  expect(await n(`select count(*) n from horsegpt.app_runs where id = $1`, [r.id]) === 0, "horse's own choice was ignored");
});

await check("members read Public and Members runs, never someone's Only me run", async () => {
  const O = await member(), M = await member();
  const pub = await run(O), mem = await run(O, { audience: "members" }), mine = await run(O, { audience: "owner" });
  await as("authenticated", M);
  expect(await n(`select count(*) n from horsegpt.app_runs where id = any($1)`, [[pub.id, mem.id]]) === 2, "member missed open runs");
  expect(await n(`select count(*) n from horsegpt.app_runs where id = $1`, [mine.id]) === 0, "member read an Only me run");
});

await check("entry fee on a run: other members can't read it; the owner reads own fees only", async () => {
  const O = await member(), M = await member();
  const r = await run(O);
  await as("authenticated", M);
  await mustFail(`select entry_fee_cents from horsegpt.app_runs where id = $1`, [r.id], /permission denied/);
  expect(await n(`select count(*) n from horsegpt.my_run_fees() where run_id = $1`, [r.id]) === 0, "my_run_fees leaked");
  await as("authenticated", O);
  expect(Number((await one(`select entry_fee_cents from horsegpt.my_run_fees() where run_id = $1`, [r.id])).entry_fee_cents) === 6000, "owner can't read fee");
});

await check("entry fee lines start Only me; shared to Members, other members see them", async () => {
  const O = await member(), M = await member();
  await as("authenticated", O);
  const f = await one(`insert into horsegpt.entry_fees (event_name, paid_on, amount_cents) values ('SAMPLE SERIES', current_date, 6000) returning id, audience`);
  expect(f.audience === "owner", `fee started ${f.audience}`);
  await as("authenticated", M);
  expect(await n(`select count(*) n from horsegpt.entry_fees where id = $1`, [f.id]) === 0, "another member read an Only me fee");
  await as("authenticated", O);
  await db.query(`update horsegpt.entry_fees set audience = 'members' where id = $1`, [f.id]);
  await as("authenticated", M);
  expect(await n(`select count(*) n from horsegpt.entry_fees where id = $1`, [f.id]) === 1, "shared fee not visible");
  await db.query(`update horsegpt.entry_fees set amount_cents = 1 where id = $1`, [f.id]);
  await asOwner();
  expect(Number((await one(`select amount_cents from horsegpt.entry_fees where id = $1`, [f.id])).amount_cents) === 6000, "another member changed it");
});

await check("goals: a money goal starts Only me, other goals start Public", async () => {
  const O = await member();
  await as("authenticated", O);
  const money = await one(`insert into horsegpt.season_goals (season, kind, label, target) values (2027, 'money', 'Win 20k', 20000) returning audience`);
  const runs = await one(`insert into horsegpt.season_goals (season, kind, label, target) values (2027, 'runs', 'Run 40 times', 40) returning audience`);
  expect(money.audience === "owner" && runs.audience === "public", `money ${money.audience}, runs ${runs.audience}`);
});

await check("rider picks initials on own results; visitors still see the run", async () => {
  const O = await member();
  await as("authenticated", O);
  const p = await one(`insert into horsegpt.profiles (kind, slug, name) values ('rider', 'sample-rider-' || substr(md5(random()::text), 1, 8), 'Sample Rider') returning id`);
  await db.query(`select horsegpt.set_rider_name_choice($1, true)`, [p.id]);
  expect(await n(`select count(*) n from horsegpt.result_rider_prefs where rider_profile_id = $1 and show_initials`, [p.id]) === 1, "choice not saved");
  await as("anon", null);
  const shown = (await one(`select horsegpt.rider_shown($1, 'Sample Rider') s`, [p.id])).s;
  expect(shown === "S. R.", `visitors saw ${shown}`);
  await mustFail(`select rider_name from horsegpt.app_runs limit 1`, [], /permission denied/);
  const M = await member();
  await as("authenticated", M);
  await mustFail(`select horsegpt.set_rider_name_choice($1, false)`, [p.id], /./);
});

await finish();
