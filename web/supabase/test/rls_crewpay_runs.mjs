// CrewPay hours and pay runs: a yes on each clocked stretch, approving, paying, taking off, and changes made in between.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows } from "./harness/barn_care-helpers.mjs";
import { flag, hours, lines, mark, payOut, place, start, worker } from "./harness/crewpay-helpers.mjs";

const TZ = "America/Denver";
async function clocked(w, from, to) {
  await asOwner();
  const id = (await one(`insert into horsegpt.time_entries (barn_id, user_id, clock_in, clock_out) values ($1, $2, $3, $4) returning id`, [w.barn, w.S.id, from, to])).id;
  await as("authenticated", w.O.id);
  return id;
}
const yes = async (ids) => (await one(`select horsegpt.crew_hours_ok($1, $2) n`, [ids, TZ])).n;
const cards = (w, from = "2026-12-06", to = "2026-12-12") => rows(`select entry_id, crew_id, day::text, hours::float, ok_hours::float, paid from horsegpt.crew_hours($1, $2, $3, $4)`, [w.barn, from, to, TZ]);

await check("clocked hours wait for a yes, land on the local day, and count once", async () => {
  const w = await place("TX", "other");
  const c = await worker(w, { user: w.S.id });
  const e = await clocked(w, "2026-12-08T02:00:00Z", "2026-12-08T05:30:00Z"); // Monday evening in Denver
  eq(await cards(w), [{ entry_id: e, crew_id: c, day: "2026-12-07", hours: 3.5, ok_hours: null, paid: false }], "waiting");
  await mustFail(`select horsegpt.crew_run_start($1, '2026-12-06', '2026-12-12')`, [w.barn], /HG_NOTHING/);
  eq([await yes([e]), await yes([e])], [1, 0], "one yes");
  eq((await cards(w))[0].ok_hours, 3.5, "said yes");
  await mustFail(`select horsegpt.crew_hours_fix($1, '2026-12-08T02:00:00Z', '2026-12-08T04:00:00Z', 'America/Denver')`, [e], /HG_HAS_YES/);
  await db.query(`select horsegpt.crew_hours_undo($1)`, [e]);
  await db.query(`select horsegpt.crew_hours_fix($1, '2026-12-08T02:00:00Z', '2026-12-08T04:00:00Z', 'America/Denver')`, [e]);
  await asOwner();
  eq((await rows(`select body from horsegpt.notifications where user_id = $1 and title = 'Your clocked hours were changed'`, [w.S.id])).map((n) => n.body),
    ["Before: Dec 7, 7:00 PM to Dec 7, 10:30 PM. Now: Dec 7, 7:00 PM to Dec 7, 9:00 PM. If that is wrong, tell the ones who run the barn"], "the worker is told both");
  await as("authenticated", w.O.id);
  eq(await yes([e]), 1, "two hours now");
  const run = await start(w, "2026-12-06", "2026-12-12");
  eq((await lines(run))[0].total, 4000, "2 x $20");
  await payOut(run);
  await mustFail(`select horsegpt.crew_hours_undo($1)`, [e], /HG_NOT_FOUND/);
  eq((await cards(w))[0].paid, true, "paid");
});

await check("a fixed clock time keeps the old one: the barn and the worker see both, however often it's fixed", async () => {
  const w = await place("TX", "other");
  await worker(w, { user: w.S.id });
  const e = await clocked(w, "2026-12-07T14:00:00Z", null), fix = (a, b) => db.query(`select horsegpt.crew_hours_fix($1, $2, $3, $4)`, [e, a, b, TZ]);
  const first = async () => (await rows(`select was_in, was_out from horsegpt.crew_hours($1, '2026-12-06', '2026-12-12', $2)`, [w.barn, TZ]))[0];
  eq(await first(), { was_in: null, was_out: null }, "nothing was changed yet");
  await fix("2026-12-07T14:00:00Z", "2026-12-07T22:00:00Z");
  await mustFail(`select horsegpt.crew_hours_fix($1, '2026-12-07T14:00:00Z', '2026-12-07T22:00:00Z', 'UTC')`, [e], /HG_SAME_TIMES/);
  await mustFail(`select horsegpt.crew_hours_fix($1, '2026-12-07T14:00:00Z', '2026-12-07T21:00:00Z', 'Nowhere')`, [e], /HG_BAD_ZONE/);
  await fix("2026-12-07T15:00:00Z", "2026-12-07T21:00:00Z");
  eq(JSON.parse(JSON.stringify(await first())), { was_in: "2026-12-07T14:00:00.000Z", was_out: null }, "as it was clocked at first");
  await mustFail(`delete from horsegpt.crew_told`, [], /permission denied/);
  await mustFail(`update horsegpt.crew_told set was_in = now()`, [], /permission denied/);
  await as("authenticated", w.S.id);
  const iso = (d) => d && new Date(d).toISOString().slice(11, 16);
  const seen = (await one(`select horsegpt.crew_mine() j`)).j.jobs[0].fixed.map((f) => [f.was_in, f.was_out, f.now_in, f.now_out].map(iso)).sort();
  eq(seen, [["14:00", null, "14:00", "22:00"], ["14:00", "22:00", "15:00", "21:00"]], "the worker reads each change");
  eq((await one(`select horsegpt.my_data_export() j`)).j.crew_my_hours_changed.length, 2, "and can download them");
  eq(await cnt(`select count(*) n from horsegpt.crew_told`), 0, "through their own page only");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.crew_told`), 0, "a stranger reads none");
});

await check("nobody without money access can read, approve or change hours", async () => {
  const w = await place();
  await worker(w, { user: w.S.id });
  const e = await clocked(w, "2026-12-08T15:00:00Z", "2026-12-08T18:00:00Z");
  for (const who of [w.S, w.C, w.X]) {
    await as("authenticated", who.id);
    await mustFail(`select * from horsegpt.crew_hours($1, '2026-12-06', '2026-12-12', 'UTC')`, [w.barn], /HG_NOT_ALLOWED/);
    eq(await yes([e]), 0, "no yes");
    await mustFail(`select horsegpt.crew_hours_fix($1, '2026-12-08T15:00:00Z', '2026-12-08T23:00:00Z', 'UTC')`, [e], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.crew_run_start($1, '2026-12-06', '2026-12-12')`, [w.barn], /HG_NOT_ALLOWED/);
  }
  await as("authenticated", w.O.id);
  for (const [a, b] of [["2026-12-08T15:00:00Z", "2026-12-08T14:00:00Z"], ["2026-12-08T15:00:00Z", "2026-12-09T16:00:00Z"], ["2099-01-01T00:00:00Z", "2099-01-01T01:00:00Z"]]) {
    await mustFail(`select horsegpt.crew_hours_fix($1, $2, $3, 'UTC')`, [e, a, b], /HG_BAD_TIMES/);
  }
});

await check("hours still waiting for a yes are said on the run", async () => {
  const w = await place("TX", "farm");
  const c = await worker(w, { user: w.S.id });
  await hours(c, "2026-12-07", [4]);
  await clocked(w, "2026-12-09T15:00:00Z", "2026-12-09T18:00:00Z");
  eq((await lines(await start(w, "2026-12-06", "2026-12-12")))[0].flags.includes("hours_waiting"), true, "flag");
});

await check("draft, approved, paid: one step at a time, and hours changed in between stop it", async () => {
  const w = await place("TX", "farm");
  const c = await worker(w);
  await hours(c, "2026-12-07", [8]);
  const run = await start(w, "2026-12-06", "2026-12-12");
  await mustFail(`select horsegpt.crew_run_start($1, '2026-12-06', '2026-12-12')`, [w.barn], /HG_OPEN_RUN/);
  await mustFail(`select horsegpt.crew_run_mark($1, 'paid')`, [run], /HG_STALE/);
  await mark(run, "approved");
  await hours(c, "2026-12-08", [2]);
  await mustFail(`select horsegpt.crew_run_mark($1, 'paid', '2026-12-12', 'cash')`, [run], /HG_CHANGED/);
  eq(await cnt(`select count(*) n from horsegpt.crewpay_runs`), 0, "nothing was paid");
  await mark(run, "draft");
  await mark(run, "refresh");
  await payOut(run);
  eq(await one(`select amount_cents::int a, kind from horsegpt.expenses`), { a: 20000, kind: "staff" }, "one cost in the books");
  for (const to of ["draft", "refresh", "delete", "paid"]) await mustFail(`select horsegpt.crew_run_mark($1, $2)`, [run, to], /HG_STALE/);
  await mustFail(`update horsegpt.crew_run_lines set add_cents = 1`, [], /permission denied/);
  await mustFail(`delete from horsegpt.crew_runs`, [], /permission denied/);
});

await check("money added or taken off needs a reason, stays when hours change, and can't leave less than nothing", async () => {
  const w = await place("TX", "farm");
  const c = await worker(w);
  await hours(c, "2026-12-07", [8]);
  const run = await start(w, "2026-12-06", "2026-12-12");
  const l = (await lines(run))[0].id;
  const adjust = (...p) => [`select horsegpt.crew_run_adjust($1, $2, $3, $4, $5)`, [l, ...p]];
  await mustFail(...adjust(500, null, 0, null), /HG_WHY/);
  await mustFail(...adjust(0, null, 500, " "), /HG_WHY/);
  await db.query(...adjust(5000, "Hauled hay", 2000, "Rent"));
  await hours(c, "2026-12-08", [1]);
  await mark(run, "refresh");
  eq((await lines(run))[0].total, 18000 + 5000 - 2000, "kept");
  await db.query(...adjust(0, null, 18000, "All of it"));
  await mustFail(`select horsegpt.crew_run_mark($1, 'approved')`, [run], /HG_NOTHING_LEFT/);
  await db.query(...adjust(0, null, 0, null));
  await mark(run, "approved");
  await mustFail(...adjust(100, "Late", 0, null), /HG_APPROVED/);
});

await check("a closed month stops the whole pay run, not half of it", async () => {
  const w = await place("TX", "farm");
  for (const name of ["A", "B"]) await hours(await worker(w, { name }), "2026-12-07", [8]);
  const run = await start(w, "2026-12-06", "2026-12-12");
  await mark(run, "approved");
  await db.query(`select horsegpt.money_close($1, '2026-11-30')`, [w.barn]);
  await mustFail(`select horsegpt.crew_run_mark($1, 'paid', '2026-11-15', 'cash')`, [run], /HG_BOOKS_CLOSED/);
  eq(await cnt(`select count(*) n from horsegpt.crewpay_runs`), 0, "nobody was marked paid");
});

await check("a member's own crew works without a barn, and two members' runs don't mix", async () => {
  const w = await place("TX", "farm");
  const run = async (who) => {
    await as("authenticated", who);
    const c = (await one(`insert into horsegpt.money_crew (name, worker_type, rate_cents) values ('Own hand', 'employee', 1000) returning id`)).id;
    await db.query(`insert into horsegpt.crew_setup (work_state, work_kind) values ('TX', 'farm')`);
    await hours(c, "2026-12-07", [5], 1000);
    return (await one(`select horsegpt.crew_run_start(null, '2026-12-06', '2026-12-12') id`)).id;
  };
  const a = await run(w.O.id), b = await run(w.X.id);
  eq([(await lines(b))[0].total, (await lines(a)).length], [5000, 0], "each sees their own");
  await mustFail(`select horsegpt.crew_run_mark($1, 'delete')`, [a], /HG_NOT_FOUND/);
});

await check("switched off: nothing starts and nothing saved is lost; pay rules are changed by an admin only", async () => {
  const w = await place("TX", "farm");
  await hours(await worker(w), "2026-12-07", [8]);
  const id = await start(w, "2026-12-06", "2026-12-12");
  await mustFail(`select horsegpt.admin_crew_pay_rule(null, '{}', 'x')`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_crew_paper_kind(null, '{}', 'x')`, [], /Only an admin/);
  await mustFail(`update horsegpt.crew_pay_rules set week_after = 1`, [], /permission denied/);
  await flag("app_crewpay", false);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.crew_run_mark($1, 'approved')`, [id], /HG_OFF/);
  eq(await cnt(`select count(*) n from horsegpt.crew_run_lines`), 1, "kept");
  await as("authenticated", w.AD.id);
  const us = (await one(`select to_jsonb(x) j from horsegpt.crew_pay_rules x where state = 'US' and work_kind = 'farm'`)).j;
  await mustFail(`select horsegpt.admin_crew_pay_rule($1, $2, 'x')`, [us.id, JSON.stringify({ ...us, active: false })], /HG_KEEP_FEDERAL/);
  await db.query(`select horsegpt.admin_crew_paper_kind(null, $1, 'New paper')`, [JSON.stringify({ paper_key: "cpr", label: "CPR card", who: "everyone" })]);
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.audit_log where action = 'crew_paper_kind.save'`), 1, "written in the log");
});

await finish();
