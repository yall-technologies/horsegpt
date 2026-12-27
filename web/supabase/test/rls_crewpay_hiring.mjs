// CrewPay hiring: who sees the people who asked for a job, how an offer is sent and answered, and how somebody lands on the crew.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows } from "./harness/barn_care-helpers.mjs";
import { flag, place } from "./harness/crewpay-helpers.mjs";

const person = async (w, name = "Pat") => (await one(`insert into horsegpt.crew_applicants (barn_id, name, phone, notes) values ($1, $2, '555-0100', 'Good with colts') returning id`, [w.barn, name])).id;
const offer = async (a, o = {}) => (await one(`insert into horsegpt.crew_offers (applicant_id, title, pay_by, rate_cents, terms) values ($1, $2, 'hour', $3, 'Mornings') returning id`, [a, o.title ?? "Barn hand", o.rate ?? 1800])).id;
const to = (id, p) => db.query(`select horsegpt.crew_offer_mark($1, $2)`, [id, p]);
const TABLES = ["crew_applicants", "crew_references", "crew_offers"];
/** A member who answered the owner's job post, brought in from it. */
async function answered(w) {
  await as("authenticated", w.O.id);
  const job = (await one(`insert into horsegpt.job_posts (title, kind, description) values ('Barn hand', 'part_time', 'Feed, turn out and clean stalls every morning.') returning id`)).id;
  await asOwner();
  await db.query(`insert into horsegpt.job_contacts (job_id, user_id) values ($1, $2)`, [job, w.X.id]);
  await as("authenticated", w.O.id);
  eq((await one(`select horsegpt.crew_from_job($1, $2) n`, [job, w.barn])).n, 1, "one came in");
  eq((await one(`select horsegpt.crew_from_job($1, $2) n`, [job, w.barn])).n, 0, "and only once");
  return { job, id: (await one(`select id from horsegpt.crew_applicants where user_id = $1`, [w.X.id])).id };
}

await check("the owner and a manager see who asked; staff, clients, vets and strangers don't", async () => {
  const w = await place();
  const a = await person(w);
  await db.query(`insert into horsegpt.crew_references (applicant_id, name, said) values ($1, 'Old boss', 'On time')`, [a]);
  await offer(a);
  await as("authenticated", w.M.id);
  for (const t of TABLES) eq(await cnt(`select count(*) n from horsegpt.${t}`), 1, `the manager reads ${t}`);
  await as("authenticated", w.AD.id);
  await db.query(`select 1`);
  for (const who of [w.S, w.N, w.C, w.V, w.X]) {
    await as("authenticated", who.id);
    for (const t of TABLES) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} hidden`);
    await mustFail(`insert into horsegpt.crew_applicants (barn_id, name) values ($1, 'x')`, [w.barn], /row-level security/);
    await mustFail(`insert into horsegpt.crew_references (applicant_id, name) values ($1, 'x')`, [a], /row-level security/);
    await mustFail(`insert into horsegpt.crew_offers (applicant_id, title, rate_cents) values ($1, 'x', 1)`, [a], /row-level security/);
    await mustFail(`select horsegpt.crew_stage($1, 'talking')`, [a], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.crew_hire($1)`, [a], /HG_NOT_FOUND/);
  }
  await as("anon");
  await mustFail(`select 1 from horsegpt.crew_applicants`, [], /permission denied/);
});

await check("a stage, an account and the crew row can't be written by hand", async () => {
  const w = await place();
  const a = await person(w);
  await mustFail(`update horsegpt.crew_applicants set stage = 'hired' where id = $1`, [a], /permission denied/);
  await mustFail(`insert into horsegpt.crew_applicants (barn_id, name, user_id) values ($1, 'x', $2)`, [w.barn, w.X.id], /permission denied/);
  await mustFail(`select horsegpt.crew_stage($1, 'hired')`, [a], /HG_BAD_VALUE/);
  await db.query(`select horsegpt.crew_stage($1, 'talking')`, [a]);
  eq((await one(`select stage from horsegpt.crew_applicants where id = $1`, [a])).stage, "talking", "moved");
});

await check("only the one who posted the job can bring in its people", async () => {
  const w = await place();
  const { job } = await answered(w);
  await as("authenticated", w.M.id);
  await mustFail(`select horsegpt.crew_from_job($1, $2)`, [job, w.barn], /HG_NOT_FOUND/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.crew_from_job($1, null)`, [job], /HG_NOT_FOUND/);
});

await check("an offer to a member: they see it once it's sent, only they answer, and its words stay", async () => {
  const w = await place();
  const { id: a } = await answered(w);
  const o = await offer(a);
  await as("authenticated", w.X.id);
  const mine = async () => (await one(`select horsegpt.crew_mine() j`)).j;
  eq((await mine()).offers, [], "a draft isn't shown");
  await mustFail(`select horsegpt.crew_offer_answer($1, true)`, [o], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  await to(o, "sent");
  eq((await one(`select stage from horsegpt.crew_applicants where id = $1`, [a])).stage, "offer", "the stage follows");
  eq((await rows(`update horsegpt.crew_offers set rate_cents = 1 where id = $1 returning id`, [o])).length, 0, "the pay can't change now");
  await mustFail(`select horsegpt.crew_offer_mark($1, 'yes')`, [o], /HG_THEIR_ANSWER/);
  await mustFail(`select horsegpt.crew_hire($1)`, [a], /HG_NO_YES/);
  await mustFail(`select horsegpt.crew_stage($1, 'no')`, [a], /HG_OPEN_OFFER/);
  await as("authenticated", w.C.id);
  await mustFail(`select horsegpt.crew_offer_answer($1, true)`, [o], /HG_NOT_FOUND/);
  await as("authenticated", w.X.id);
  const seen = (await mine()).offers[0];
  eq([seen.title, seen.rate_cents, seen.status, seen.place], ["Barn hand", 1800, "sent", "Cedar Draw"], "what they read");
  if (JSON.stringify(await mine()).includes("colts")) throw new Error("the notes leaked");
  await db.query(`select horsegpt.crew_offer_answer($1, true, 'Thank you')`, [o]);
  await mustFail(`select horsegpt.crew_offer_answer($1, false)`, [o], /HG_STALE/);
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and title like '%said yes%'`, [w.O.id]), 1, "the sender is told");
  await as("authenticated", w.O.id);
  const crew = (await one(`select horsegpt.crew_hire($1) id`, [a])).id;
  eq(await one(`select user_id, pay_by, rate_cents::int, worker_type from horsegpt.money_crew where id = $1`, [crew]), { user_id: w.X.id, pay_by: "hour", rate_cents: 1800, worker_type: "employee" }, "on the crew with the pay they agreed to");
  await mustFail(`select horsegpt.crew_hire($1)`, [a], /HG_HIRED/);
  await mustFail(`select horsegpt.crew_stage($1, 'no')`, [a], /HG_HIRED/);
});

await check("a manager without money access can make the offer but not put anyone on the crew", async () => {
  const w = await place();
  const a = await person(w);
  await as("authenticated", w.M.id);
  if ((await one(`select horsegpt.barn_can($1, 'money') y`, [w.barn])).y) { await asOwner(); await db.query(`update horsegpt.barn_members set can_see_money = false where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]); await as("authenticated", w.M.id); }
  const o = await offer(a);
  await to(o, "sent");
  await to(o, "yes"); // no account: the answer is written down
  await mustFail(`select horsegpt.crew_hire($1)`, [a], /HG_NO_MONEY/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.crew_hire($1)`, [a]);
});

await check("one open offer at a time; taken back, a new one can go out", async () => {
  const w = await place();
  const a = await person(w);
  const o = await offer(a);
  await mustFail(`insert into horsegpt.crew_offers (applicant_id, title, rate_cents) values ($1, 'x', 1)`, [a], /crew_offers_one_open/);
  await to(o, "sent");
  eq((await rows(`delete from horsegpt.crew_offers where id = $1 returning id`, [o])).length, 0, "a sent offer isn't erased");
  await to(o, "taken_back");
  await offer(a, { title: "Groom" });
});

await check("the interview is on the calendar of who set it, moves with the time and goes when it's over", async () => {
  const w = await place();
  const a = await person(w);
  const at = () => rows(`select starts_at > now() + interval '36 hours' late, created_by from horsegpt.calendar_events where source_id = $1 and status = 'open'`, [a]);
  await db.query(`update horsegpt.crew_applicants set meet_at = now() + interval '1 day' where id = $1`, [a]);
  eq(await at(), [{ late: false, created_by: w.O.id }], "one item");
  await as("authenticated", w.M.id);
  await db.query(`update horsegpt.crew_applicants set meet_at = now() + interval '2 days' where id = $1`, [a]);
  await asOwner();
  eq(await at(), [{ late: true, created_by: w.O.id }], "moved, still the owner's");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.crew_stage($1, 'no')`, [a]);
  eq(await at(), [], "gone");
});

await check("a blocked member can't be sent an offer; the switch and the daily top hold", async () => {
  const w = await place();
  const { id: a } = await answered(w);
  const o = await offer(a);
  await as("authenticated", w.X.id);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [w.X.id, w.O.id]);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.crew_offer_mark($1, 'sent')`, [o], /HG_BLOCKED/);
  await flag("app_crewpay", false);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.crew_offer_mark($1, 'sent')`, [o], /HG_OFF/);
  eq(await cnt(`select count(*) n from horsegpt.crew_applicants`), 1, "off keeps what was saved");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '1' where key = 'crewpay_rows_per_day'`);
  await as("authenticated", w.O.id);
  await mustFail(`insert into horsegpt.crew_applicants (barn_id, name) values ($1, 'x')`, [w.barn], /HG_RATE_LIMIT/);
});

await check("a block with the one who keeps the pay stops an offer too, whoever of the two made it and whoever sends it", async () => {
  for (const way of ["worker", "owner"]) {
    await db.query("savepoint way");
    const w = await place();
    await as("authenticated", w.M.id);
    const a = await person(w);
    await asOwner();
    await db.query(`update horsegpt.crew_applicants set user_id = $2 where id = $1`, [a, w.X.id]);
    eq((await one(`select horsegpt.money_keeper($1, $2) k`, [w.M.id, w.barn])).k, w.O.id, "the manager added them, the owner keeps the pay");
    await as("authenticated", w.M.id);
    const o = await offer(a);
    const pair = way === "worker" ? [w.X.id, w.O.id] : [w.O.id, w.X.id];
    await as("authenticated", pair[0]);
    await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, pair);
    for (const sender of [w.M.id, w.O.id]) {
      await as("authenticated", sender);
      await mustFail(`select horsegpt.crew_offer_mark($1, 'sent')`, [o], /HG_BLOCKED/);
    }
    await asOwner();
    eq(await one(`select status, sent_at from horsegpt.crew_offers where id = $1`, [o]), { status: "draft", sent_at: null }, "still a draft");
    eq(await cnt(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'crew_offer'`, [w.X.id]), 0, "no notice");
    await db.query(`delete from horsegpt.blocks where blocker = $1 and blocked = $2`, pair);
    await as("authenticated", w.M.id);
    await to(o, "sent");
    await asOwner();
    eq((await one(`select status from horsegpt.crew_offers where id = $1`, [o])).status, "sent", "goes out once the block is gone");
    await db.query("rollback to savepoint way");
  }
});

await check("a block with the manager who added them still stops the owner's offer", async () => {
  const w = await place();
  await as("authenticated", w.M.id);
  const a = await person(w);
  await asOwner();
  await db.query(`update horsegpt.crew_applicants set user_id = $2 where id = $1`, [a, w.X.id]);
  await as("authenticated", w.X.id);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [w.X.id, w.M.id]);
  await as("authenticated", w.O.id);
  const o = await offer(a);
  await mustFail(`select horsegpt.crew_offer_mark($1, 'sent')`, [o], /HG_BLOCKED/);
});

await finish();
