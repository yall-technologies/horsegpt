// CrewPay people: papers, housing, agreements and lessons stay with the ones who handle the pay; a worker sees their own job and nothing else.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, signUp, makeInvite } from "./harness/barn_care-helpers.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { hours, onTeam, payOut, place, start, worker } from "./harness/crewpay-helpers.mjs";

const T = ["crew_setup", "crew_terms", "crew_paper_marks", "crew_housing", "crew_stays", "crew_agreements", "crew_credits", "crew_runs", "crew_run_lines"];
const mine = async () => (await one(`select horsegpt.crew_mine() j`)).j;
async function full(w, user = null) {
  const c = await worker(w, { user });
  await db.query(`insert into horsegpt.crew_terms (crew_id, started_on, emergency_name, emergency_phone) values ($1, '2026-01-05', 'Aunt Jo', '555-0199')`, [c]);
  await db.query(`insert into horsegpt.crew_paper_marks (crew_id, paper_id, done_on, kept_where) select $1, id, '2026-01-05', 'Office drawer' from horsegpt.crew_paper_kinds where paper_key = 'w4'`, [c]);
  const h = (await one(`insert into horsegpt.crew_housing (barn_id, name, beds) values ($1, 'Bunkhouse', 2) returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.crew_stays (housing_id, crew_id, from_on, charge_cents) values ($1, $2, current_date - 3, 20000)`, [h, c]);
  const g = (await one(`insert into horsegpt.crew_agreements (crew_id, starts_on, duties, gets, hours_week, lessons_week) values ($1, '2026-12-01', 'Muck six stalls', 'Two lessons a week', 20, 2) returning id`, [c])).id;
  await db.query(`insert into horsegpt.crew_credits (crew_id, on_day, kind, lessons) values ($1, '2026-12-08', 'earned', 2), ($1, '2026-12-10', 'used', 0.5)`, [c]);
  await hours(c, "2026-12-07", [8, 8]);
  return { c, h, g, run: await start(w, "2026-12-06", "2026-12-12") };
}

await check("only the ones who handle the barn's money read or change any of it", async () => {
  const w = await place();
  const { c, h, g, run } = await full(w, w.S.id);
  for (const t of T) ok(await cnt(`select count(*) n from horsegpt.${t}`) > 0, `the owner reads ${t}`);
  for (const who of [w.S, w.N, w.C, w.V, w.X]) {
    await as("authenticated", who.id);
    for (const t of T) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} hidden`);
    await mustFail(`insert into horsegpt.crew_credits (crew_id, on_day, kind, lessons) values ($1, current_date, 'earned', 50)`, [c], /row-level security/);
    await mustFail(`insert into horsegpt.crew_terms (crew_id) values ($1)`, [c], /row-level security|duplicate/);
    await mustFail(`insert into horsegpt.crew_stays (housing_id, crew_id, from_on) values ($1, $2, current_date)`, [h, c], /row-level security/);
    await mustFail(`insert into horsegpt.crew_housing (barn_id, name) values ($1, 'x')`, [w.barn], /row-level security/);
    await mustFail(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.crew_run_mark($1, 'approved')`, [run], /HG_NOT_FOUND/);
    eq(await cnt(`select count(*) n from horsegpt.crew_young_list($1)`, [w.barn]), 0, "no list of who is young");
  }
  await as("anon");
  for (const t of T) await mustFail(`select 1 from horsegpt.${t}`, [], /permission denied/);
  await mustFail(`select horsegpt.crew_mine()`, [], /permission denied/);
});

await check("a worker sees their own hours, pay, agreement, lessons and housing, and never the private parts", async () => {
  const w = await place();
  const { c, g, run } = await full(w, w.S.id);
  await as("authenticated", w.S.id);
  let j = (await mine()).jobs[0];
  eq([j.id, j.place, j.work.length, j.pay, j.agreements, j.lessons], [c, "Cedar Draw", 2, [], [], 1.5], "a draft run and a draft agreement aren't shown");
  eq([j.housing.name, j.housing.charge_cents], ["Bunkhouse", 20000], "where they live");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g]);
  await payOut(run);
  await as("authenticated", w.S.id);
  j = (await mine()).jobs[0];
  eq([j.pay[0].status, Number(j.pay[0].hours), j.pay[0].total_cents, j.work], ["paid", 16, 32000, []], "their pay");
  eq(j.agreements[0].duties, "Muck six stalls", "their agreement");
  const all = JSON.stringify(await mine());
  for (const secret of ["Aunt Jo", "555-0199", "Office drawer"]) ok(!all.includes(secret), `${secret} is for the ones who run the crew`);
  await as("authenticated", w.X.id);
  eq(await mine(), { jobs: [], offers: [] }, "nobody else's");
});

await check("an agreement: agreed by the worker's typed name, and its words stay", async () => {
  const w = await place();
  const { g } = await full(w, w.S.id);
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.crew_agreement_yes($1, 'Test Rider')`, [g], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g]);
  eq((await rows(`update horsegpt.crew_agreements set duties = 'More' where id = $1 returning id`, [g])).length, 0, "the words stay");
  await mustFail(`update horsegpt.crew_agreements set status = 'agreed' where id = $1`, [g], /permission denied/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.crew_agreement_yes($1, 'x')`, [g], /HG_NOT_FOUND/);
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.crew_agreement_yes($1, ' ')`, [g], /HG_WHO/);
  await db.query(`select horsegpt.crew_agreement_yes($1, 'Test Rider')`, [g]);
  await as("authenticated", w.O.id);
  eq(await one(`select status, agreed_name, agreed_here from horsegpt.crew_agreements where id = $1`, [g]), { status: "agreed", agreed_name: "Test Rider", agreed_here: true }, "agreed");
});

await check("under 18: the run says so, a parent signs on paper, and a linked parent sees the job", async () => {
  const w = await place();
  await asOwner();
  const email = "teen.crew@example.test";
  const teen = await signUp(await makeInvite(email), email, { is_18_plus: false, date_of_birth: birthDate(16), birth_date: birthDate(16) });
  const parent = w.X.id;
  await linkParent(parent, teen);
  ok((await one(`select horsegpt.is_minor_account($1) y`, [teen])).y, "a teen account");
  await as("authenticated", w.O.id);
  const c = await worker(w, { name: "Teen" });
  await asOwner();
  await db.query(`update horsegpt.money_crew set user_id = $2 where id = $1`, [c, teen]);
  await onTeam(w, teen);
  await as("authenticated", w.O.id);
  const g = (await one(`insert into horsegpt.crew_agreements (crew_id, starts_on, duties) values ($1, '2026-12-01', 'Feed') returning id`, [c])).id;
  await db.query(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g]);
  await mustFail(`select horsegpt.crew_agreement_mark($1, 'agreed', 'Parent Name', '2026-12-02')`, [g], /HG_PARENT_NAME/);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.crew_agreement_yes($1, 'Teen')`, [g], /HG_PARENT_SIGNS/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.crew_agreement_mark($1, 'draft')`, [g]);
  await db.query(`update horsegpt.crew_agreements set parent_name = 'Parent Name' where id = $1`, [g]);
  await db.query(`select horsegpt.crew_agreement_mark($1, 'agreed', 'Parent Name', '2026-12-02')`, [g]);
  await hours(c, "2026-12-07", [3]);
  const run = await start(w, "2026-12-06", "2026-12-12");
  eq((await one(`select flags from horsegpt.crew_run_lines where run_id = $1`, [run])).flags, ["under_18"], "flagged, not stopped");
  await payOut(run);
  await as("authenticated", parent);
  const seen = await rows(`select kind, detail from horsegpt.guardian_teen_activity($1, 50)`, [teen]);
  ok(seen.some((r) => r.kind === "crew_agreement" && /Feed/.test(r.detail)), "the agreement");
  ok(seen.some((r) => r.kind === "crew_pay" && /60/.test(r.detail)), "the pay");
  await as("authenticated", w.C.id);
  await mustFail(`select * from horsegpt.guardian_teen_activity($1, 50)`, [teen], /HG_NOT_PARENT/);
});

await check("housing of one barn can't take the crew of another place", async () => {
  const w = await place();
  const { h } = await full(w);
  const own = (await one(`insert into horsegpt.money_crew (name) values ('Mine alone') returning id`)).id;
  await mustFail(`insert into horsegpt.crew_stays (housing_id, crew_id, from_on) values ($1, $2, current_date)`, [h, own], /row-level security/);
});

await check("no overtime needs a reason, dates run forward, and a paper is marked once", async () => {
  const w = await place();
  const { c } = await full(w);
  await mustFail(`update horsegpt.crew_terms set no_overtime = true where crew_id = $1`, [c], /check constraint/);
  await mustFail(`update horsegpt.crew_terms set ended_on = '2025-01-01' where crew_id = $1`, [c], /check constraint/);
  await mustFail(`insert into horsegpt.crew_paper_marks (crew_id, paper_id, done_on) select $1, id, '2026-01-06' from horsegpt.crew_paper_kinds where paper_key = 'w4'`, [c], /duplicate key/);
});

await check("download my data has the pay I got and the records I keep, not somebody else's", async () => {
  const w = await place();
  const { run } = await full(w, w.S.id);
  await payOut(run);
  const mineOnly = async () => (await one(`select horsegpt.my_data_export() j`)).j;
  const o = await mineOnly();
  ok(o.crew_housing.length === 1 && o.crew_terms.length === 1, "the owner's lists");
  await as("authenticated", w.S.id);
  const s = await mineOnly();
  eq([s.crew_my_pay.length, s.crew_my_pay[0].total_cents, s.crew_terms, s.crew_housing], [1, 32000, [], []], "the worker's");
  ok(!JSON.stringify(s).includes("Office drawer"), "not where the papers are");
});

await check("a manager who typed the records deletes their account: the barn keeps them", async () => {
  const w = await place();
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await as("authenticated", w.M.id);
  await full(w);
  await asOwner();
  const before = {};
  for (const t of T) before[t] = await cnt(`select count(*) n from horsegpt.${t}`);
  await db.query(`delete from auth.users where id = $1`, [w.M.id]);
  for (const t of T) eq(await cnt(`select count(*) n from horsegpt.${t}`), before[t], `${t} stays`);
  await as("authenticated", w.O.id);
  for (const t of T) eq(await cnt(`select count(*) n from horsegpt.${t}`), before[t], `the owner reads ${t}`);
});

await finish();
