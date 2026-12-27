// CrewPay's typed words: an under-18 reads them only with a parent linked, the parent reads the same ones for good, and a block holds.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, makeInvite, ok, one, rows, signUp } from "./harness/barn_care-helpers.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { hours, mark, onTeam, place, start, worker } from "./harness/crewpay-helpers.mjs";

const YOUTH = /HG_DM_NOT_ALLOWED: youth_rule/;
const OWN = "ZZ private words"; // stands for anything an adult could type
const mine = async () => (await one(`select horsegpt.crew_mine() j`)).j;
const send = (g, to = "sent") => db.query(`select horsegpt.crew_agreement_mark($1, $2)`, [g, to]);
const owner = (w) => as("authenticated", w.O.id);
const draft = async (c, duties = `${OWN} duties`) => (await one(`insert into horsegpt.crew_agreements (crew_id, starts_on, duties, gets, parent_name) values ($1, '2026-12-01', $2, $3, 'A Parent') returning id`, [c, duties, `${OWN} gets`])).id;
const parentReads = async (parent, teen, kind) => {
  await as("authenticated", parent);
  return (await rows(`select detail from horsegpt.guardian_teen_activity($1, 50) where kind = $2 order by detail collate "C"`, [teen, kind])).map((r) => r.detail);
};
async function teenOn(age = 15) {
  const w = await place("TX", "other");
  await asOwner();
  const email = `teen.words.${age}@example.test`, born = birthDate(Math.max(age, 13));
  const teen = await signUp(await makeInvite(email), email, { is_18_plus: false, date_of_birth: born, birth_date: born });
  if (age < 13) {
    await db.query(`alter table horsegpt.accounts disable trigger user`);
    await db.query(`update horsegpt.accounts set adult_on = $2::date + interval '18 years' where user_id = $1`, [teen, birthDate(age)]);
    await db.query(`alter table horsegpt.accounts enable trigger user`);
  }
  await onTeam(w, teen);
  await owner(w);
  const c = await worker(w, { name: `${OWN} name`, user: teen });
  return { w, teen, c };
}
async function payday(w, c, first, through) {
  await hours(c, first, [4]);
  const run = await start(w, first, through), line = (await one(`select id from horsegpt.crew_run_lines where run_id = $1`, [run])).id;
  await db.query(`select horsegpt.crew_run_adjust($1, 500, $2, 200, $3)`, [line, `${OWN} added`, `${OWN} off`]);
  await mark(run, "approved");
  return { run, line };
}

await check("a 15 year old with no parent linked: no agreement, offer or typed word reaches them, and the pay still shows", async () => {
  const { w, teen, c } = await teenOn();
  await asOwner();
  eq((await one(`select horsegpt.youth_message_rule($1, $2) r`, [w.O.id, teen])).r, "youth_rule", "a message is refused");
  await owner(w);
  const g = await draft(c);
  await mustFail(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g], YOUTH);
  await db.query(`select horsegpt.crew_agreement_mark($1, 'agreed', 'A Parent', '2026-12-02')`, [g]); // signed on paper
  const h = (await one(`insert into horsegpt.crew_housing (barn_id, name) values ($1, $2) returning id`, [w.barn, `${OWN} room`])).id;
  await db.query(`insert into horsegpt.crew_stays (housing_id, crew_id, from_on) values ($1, $2, current_date - 1)`, [h, c]);
  const { run } = await payday(w, c, "2026-12-07", "2026-12-12");
  for (const paid of [false, true]) {
    if (paid) { await owner(w); await mark(run, "paid", "2026-12-26", "cash"); }
    await as("authenticated", teen);
    const j = (await mine()).jobs[0];
    ok(!JSON.stringify(await mine()).includes(OWN), "none of the typed words");
    ok(!JSON.stringify((await one(`select horsegpt.my_data_export() j`)).j).includes(OWN), "nor in the download");
    eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and (title || coalesce(body, '')) like $2`, [teen, `%${OWN}%`]), 0, "nor in a notice");
    eq([j.held, j.agreements, j.pay[0].total_cents, j.pay[0].add_cents, j.pay[0].add_why, j.pay[0].off_why], [true, [], 8300, 500, null, null], "the numbers show and the page says words are held back");
  }
});

await check("the same offer path: refused without a parent, sent with one", async () => {
  const { w, teen } = await teenOn();
  await asOwner();
  const a = (await one(`insert into horsegpt.crew_applicants (created_by, barn_id, user_id, name) values ($1, $2, $3, 'Teen') returning id`, [w.O.id, w.barn, teen])).id;
  await owner(w);
  const o = (await one(`insert into horsegpt.crew_offers (applicant_id, title, rate_cents, terms) values ($1, $2, 1500, $3) returning id`, [a, `${OWN} title`, `${OWN} terms`])).id;
  await mustFail(`select horsegpt.crew_offer_mark($1, 'sent')`, [o], YOUTH);
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1`, [teen]), 0, "no notice");
  await linkParent(w.X.id, teen);
  await owner(w);
  await db.query(`select horsegpt.crew_offer_mark($1, 'sent')`, [o]);
  await as("authenticated", teen);
  eq((await mine()).offers[0].terms, `${OWN} terms`, "the teen reads it");
  eq(await parentReads(w.X.id, teen, "crew_offer"), [`Cedar Draw: ${OWN} title. $15.00 by the hour. ${OWN} terms`], "so does the parent");
  await asOwner();
  await db.query(`delete from horsegpt.crew_applicants where id = $1`, [a]);
  eq(await parentReads(w.X.id, teen, "crew_offer"), [`Cedar Draw (changed or taken back since): ${OWN} title. $15.00 by the hour. ${OWN} terms`], "even after it's deleted");
});

await check("with a parent linked: the parent reads every word the teen read, also after it's taken back, changed or deleted", async () => {
  const { w, teen, c } = await teenOn();
  await asOwner();
  await linkParent(w.X.id, teen);
  await owner(w);
  const long = `${"Feed and water. ".repeat(100)}LAST WORDS`, g = await draft(c, long);
  await send(g);
  await as("authenticated", teen);
  eq([(await mine()).jobs[0].agreements[0].duties, (await mine()).jobs[0].held], [long, false], "the teen reads it");
  const first = `: ${long}\nGets: ${OWN} gets\nParent: A Parent`;
  eq(await parentReads(w.X.id, teen, "crew_agreement"), [`Cedar Draw${first}`], "the parent reads all of it, not cut short");
  await owner(w);
  await send(g, "draft");
  await as("authenticated", teen);
  eq((await mine()).jobs[0].agreements, [], "taken back from the teen");
  eq(await parentReads(w.X.id, teen, "crew_agreement"), [`Cedar Draw (changed or taken back since)${first}`], "it stays for the parent");
  await owner(w);
  await db.query(`update horsegpt.crew_agreements set duties = 'Ride' where id = $1`, [g]);
  await send(g);
  eq((await parentReads(w.X.id, teen, "crew_agreement")).length, 2, "the old words and the new ones");
  const { run, line } = await (await owner(w), payday(w, c, "2026-12-07", "2026-12-12"));
  await as("authenticated", teen);
  eq((await mine()).jobs[0].pay[0].add_why, `${OWN} added`, "the reason, once a parent is linked");
  const pay = `$83.00 for 4 hours through 2026-12-12. Added $5.00: ${OWN} added. Taken off $2.00: ${OWN} off`;
  eq(await parentReads(w.X.id, teen, "crew_pay"), [`Cedar Draw (not paid yet): ${pay}`], "before it's paid");
  await owner(w);
  await mark(run, "draft");
  await db.query(`select horsegpt.crew_run_adjust($1, 0, null, 0, null)`, [line]);
  await mark(run, "approved");
  await mark(run, "paid", "2026-12-26", "cash");
  eq(await parentReads(w.X.id, teen, "crew_pay"), [`Cedar Draw (changed or taken back since): ${pay}`, "Cedar Draw: $80.00 for 4 hours through 2026-12-12"], "the reason that was taken off again stays");
});

await check("the parent's link ends: the words are held back again", async () => {
  const { w, teen, c } = await teenOn();
  await asOwner();
  await linkParent(w.X.id, teen);
  await owner(w);
  await send(await draft(c));
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
  await as("authenticated", teen);
  ok(!JSON.stringify(await mine()).includes(OWN) && (await mine()).jobs[0].held, "held back");
});

await check("under 13: only their own parent's words, even with a parent linked", async () => {
  const { w, teen, c } = await teenOn(11);
  if (!(await one(`select horsegpt.is_under_13_account($1) y`, [teen])).y) throw new Error("the made-up account isn't under 13");
  await asOwner();
  await linkParent(w.X.id, teen);
  await owner(w);
  const g = await draft(c);
  await mustFail(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g], YOUTH);
  await asOwner();
  await linkParent(w.O.id, teen);
  await owner(w);
  await send(g);
  await as("authenticated", teen);
  eq((await mine()).jobs[0].agreements[0].duties, `${OWN} duties`, "a child on the parent's own farm");
});

await check("a block holds for an agreement, whoever of the two made it, and also when a manager sends it", async () => {
  for (const way of ["worker", "owner"]) {
    await db.query("savepoint way");
    const w = await place();
    await asOwner();
    await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
    await owner(w);
    const g = await draft(await worker(w, { user: w.S.id }));
    const pair = way === "worker" ? [w.S.id, w.O.id] : [w.O.id, w.S.id];
    await as("authenticated", pair[0]);
    await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, pair);
    await owner(w);
    await mustFail(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g], /HG_BLOCKED/);
    await as("authenticated", w.M.id);
    await mustFail(`select horsegpt.crew_agreement_mark($1, 'sent')`, [g], /HG_BLOCKED/);
    await owner(w);
    await db.query(`select horsegpt.crew_agreement_mark($1, 'agreed', 'Test Rider', '2026-12-02')`, [g]); // signed on paper
    await as("authenticated", w.S.id);
    ok(!JSON.stringify(await mine()).includes(OWN), "nor by way of a paper one");
    await asOwner();
    await db.query("rollback to savepoint way");
  }
});

await finish();
