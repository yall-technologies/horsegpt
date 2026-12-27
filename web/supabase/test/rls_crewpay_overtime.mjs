// CrewPay overtime: every figure here was worked out by hand from the state's rule first, then checked against the database.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows } from "./harness/barn_care-helpers.mjs";
import { hours, lines, mark, nums, payOut, place, start, worker } from "./harness/crewpay-helpers.mjs";

const SUN = "2026-12-06"; // a Sunday
const SAT = "2026-12-12";
// [what it shows, state, kind, hours Sunday to Saturday, [hours, overtime, double, straight cents, extra cents, total cents]] at $20 an hour
const WEEKS = [
  ["federal farm work has no overtime", "TX", "farm", [0, 12, 12, 12, 12, 12, 0], [60, 0, 0, 120000, 0, 120000]],
  ["federal other work after 40 a week", "TX", "other", [0, 10, 10, 10, 10, 5, 0], [45, 5, 0, 90000, 5000, 95000]],
  ["exactly 40 is not overtime", "TX", "other", [0, 8, 8, 8, 8, 8, 0], [40, 0, 0, 80000, 0, 80000]],
  ["California farm: a 10 hour day is 2 over, in a short week", "CA", "farm", [0, 10, 8, 8, 0, 0, 0], [26, 2, 0, 52000, 2000, 54000]],
  ["California farm: past 12 in a day is double", "CA", "farm", [0, 14, 0, 0, 0, 0, 0], [14, 4, 2, 28000, 8000, 36000]],
  ["California farm: a daily hour isn't counted again in the week", "CA", "farm", [0, 10, 10, 10, 10, 10, 0], [50, 10, 0, 100000, 10000, 110000]],
  ["California farm: six 8 hour days is 8 over the week", "CA", "farm", [0, 8, 8, 8, 8, 8, 8], [48, 8, 0, 96000, 8000, 104000]],
  ["California farm: seventh day in a row, 8 at time and a half and the rest double", "CA", "farm", [6, 6, 6, 6, 6, 6, 10], [46, 8, 2, 92000, 12000, 104000]],
  ["Colorado farm after 48", "CO", "farm", [0, 13, 13, 13, 13, 0, 0], [52, 4, 0, 104000, 4000, 108000]],
  ["Colorado other work after 12 a day", "CO", "other", [0, 13, 0, 0, 0, 0, 0], [13, 1, 0, 26000, 1000, 27000]],
  ["Colorado other work: day and week together", "CO", "other", [0, 13, 13, 13, 9, 0, 0], [48, 8, 0, 96000, 8000, 104000]],
  ["Maryland farm after 60", "MD", "farm", [0, 13, 13, 13, 13, 13, 0], [65, 5, 0, 130000, 5000, 135000]],
  ["Minnesota farm after 48", "MN", "farm", [0, 10, 10, 10, 10, 10, 0], [50, 2, 0, 100000, 2000, 102000]],
  ["Hawaii farm after 48", "HI", "farm", [0, 10, 10, 10, 10, 10, 0], [50, 2, 0, 100000, 2000, 102000]],
  ["New York farm after 52 in 2026", "NY", "farm", [0, 11, 11, 11, 11, 11, 0], [55, 3, 0, 110000, 3000, 113000]],
  ["Oregon farm after 48 in 2026", "OR", "farm", [0, 10, 10, 10, 10, 10, 0], [50, 2, 0, 100000, 2000, 102000]],
  ["Washington farm after 40", "WA", "farm", [0, 9, 9, 9, 9, 9, 0], [45, 5, 0, 90000, 5000, 95000]],
];
for (const [what, state, kind, days, want] of WEEKS) {
  await check(what, async () => {
    const w = await place(state, kind);
    await hours(await worker(w), SUN, days);
    eq(nums((await lines(await start(w, SUN, SAT)))[0]), want, `${state} ${kind}`);
  });
}

await check("a rule starts on its day: Oregon 48 in 2026 and 40 from 2027, New York 52 then 48 in 2028", async () => {
  for (const [state, from, want] of [["OR", "2026-12-13", 2], ["OR", "2027-01-10", 10], ["NY", "2027-12-05", 0], ["NY", "2028-01-09", 2]]) {
    await db.query("savepoint one");
    const w = await place(state, "farm");
    await hours(await worker(w), from, [0, 10, 10, 10, 10, 10, 0]);
    const run = await start(w, from, (await one(`select ($1::date + 6)::text d`, [from])).d);
    eq((await lines(run))[0].ot, want, `${state} from ${from}`);
    await asOwner();
    await db.query("rollback to savepoint one");
  }
});

await check("a week the new rule starts in goes by the new rule", async () => {
  const w = await place("OR", "farm");
  await hours(await worker(w), "2026-12-27", [0, 10, 10, 10, 10, 5, 0]); // Friday is January 1, 2027
  eq((await lines(await start(w, "2026-12-27", "2027-01-02")))[0].ot, 5, "45 hours, 40 allowed");
});

await check("the first day of the work week changes which hours go together", async () => {
  const days = [10, 0, 10, 10, 10, 10]; // Sunday, then Tuesday to Friday
  const want = { 0: 10, 1: 0 };
  for (const starts of [0, 1]) {
    await db.query("savepoint one");
    const w = await place("TX", "other", starts);
    await hours(await worker(w), SUN, days);
    eq((await lines(await start(w, SUN, SAT)))[0].ot, want[starts], `week from day ${starts}`);
    await asOwner();
    await db.query("rollback to savepoint one");
  }
});

await check("two rates in one week: the extra goes by the average of that week", async () => {
  const w = await place("TX", "other");
  const c = await worker(w);
  await hours(c, SUN, [0, 10, 10, 10], 1500); // 30 at $15 = $450
  await hours(c, "2026-12-10", [10, 10], 2000); // 20 at $20 = $400; $850 over 50 hours is $17, half is $8.50, times 10 is $85
  eq(nums((await lines(await start(w, SUN, SAT)))[0]), [50, 10, 0, 85000, 8500, 93500], "weighted");
});

await check("cents round once, at the end", async () => {
  const w = await place("TX", "other");
  await hours(await worker(w), SUN, [0, 10, 10, 10, 10, 3.33], 1733); // 3.33 x 0.5 x $17.33 = $28.85445; straight 4 x $173.30 + $57.71
  eq(nums((await lines(await start(w, SUN, SAT)))[0]), [43.33, 3.33, 0, 75091, 2885, 77976], "to the cent");
});

await check("two weeks in one run are counted apart", async () => {
  const w = await place("TX", "other");
  const c = await worker(w);
  await hours(c, SUN, [0, 10, 10, 10, 10, 10]); // 50
  await hours(c, "2026-12-13", [0, 10, 10, 10]); // 30: 80 together, but only the first week is over
  const l = (await lines(await start(w, SUN, "2026-12-19")))[0];
  eq(nums(l), [80, 10, 0, 160000, 10000, 170000], "80 hours");
  eq(l.weeks.map((x) => [x.week, Number(x.hours), Number(x.overtime)]), [[SUN, 50, 10], ["2026-12-13", 30, 0]], "week by week");
});

await check("a payday in the middle of a week: the next one pays the rest of the overtime and never twice", async () => {
  const w = await place("TX", "other");
  const c = await worker(w);
  await hours(c, SUN, [0, 14, 14, 14]); // 42 through Wednesday
  const a = await start(w, SUN, "2026-12-09");
  eq(nums((await lines(a))[0]), [42, 2, 0, 84000, 2000, 86000], "first payday");
  await payOut(a);
  await hours(c, "2026-12-10", [8]);
  const b = await start(w, "2026-12-10", SAT);
  eq(nums((await lines(b))[0]), [8, 8, 0, 16000, 8000, 24000], "all 8 are over");
  await payOut(b);
  await mustFail(`select horsegpt.crew_run_start($1, $2, $3)`, [w.barn, SUN, SAT], /HG_NOTHING/);
  eq(await cnt(`select sum(amount_cents) n from horsegpt.crewpay_runs`), 110000, "50 x $20 and 10 x $10");
});

await check("hours handed in late for a week that was paid bring their overtime with them", async () => {
  const w = await place("CA", "farm");
  const c = await worker(w);
  await hours(c, "2026-12-07", [8, 8, 8, 8, 8]);
  await payOut(await start(w, SUN, SAT));
  await hours(c, "2026-12-07", [3]); // Monday was really 11
  eq(nums((await lines(await start(w, SUN, "2026-12-19")))[0]), [3, 3, 0, 6000, 3000, 9000], "3 over that Monday");
});

await check("a payment taken back in Money is owed again in full", async () => {
  const w = await place("TX", "other");
  await hours(await worker(w), SUN, [0, 10, 10, 10, 10, 5]);
  const a = await start(w, SUN, SAT);
  await payOut(a);
  const paid = (await one(`select paid_id from horsegpt.crew_run_lines where run_id = $1`, [a])).paid_id;
  await db.query(`select horsegpt.money_crew_unpay($1)`, [paid]);
  eq(nums((await lines(await start(w, SUN, SAT)))[0]), [45, 5, 0, 90000, 5000, 95000], "the same figures once more");
});

await check("work paid straight from Money without overtime is caught up when more of that week is paid", async () => {
  const w = await place("TX", "other");
  const c = await worker(w);
  await hours(c, SUN, [0, 14, 14, 14]);
  await db.query(`select horsegpt.money_crew_pay($1, '2026-12-09')`, [c]);
  await hours(c, "2026-12-10", [8]);
  eq(nums((await lines(await start(w, SUN, SAT)))[0]), [8, 10, 0, 16000, 10000, 26000], "all 10 over hours of the week");
});

await check("only employees paid by the hour get overtime, and the run says why when it adds none", async () => {
  const w = await place("CA", "farm");
  const week = [0, 12, 12, 12, 12, 12];
  for (const [name, o] of [["A contractor", { type: "contractor" }], ["B by the day", { by: "day" }], ["C exempt", {}], ["D hourly", {}]]) await hours(await worker(w, { name, ...o }), SUN, week);
  await db.query(`insert into horsegpt.crew_terms (crew_id, no_overtime, no_overtime_why) select id, true, 'Range work' from horsegpt.money_crew where name = 'C exempt'`);
  const got = await lines(await start(w, SUN, SAT));
  eq(got.map((l) => [l.name[0], l.extra, l.flags]), [["A", 0, []], ["B", 0, ["not_by_hour"]], ["C", 0, ["no_overtime"]], ["D", 20000, []]], "four people");
});

await check("one worker in another state or another kind of work goes by their own", async () => {
  const w = await place("TX", "farm");
  const a = await worker(w, { name: "A" }), b = await worker(w, { name: "B" }), c = await worker(w, { name: "C" });
  for (const x of [a, b, c]) await hours(x, SUN, [0, 10, 10, 10, 10, 5]);
  await db.query(`insert into horsegpt.crew_terms (crew_id, work_state) values ($1, 'WA')`, [b]);
  await db.query(`insert into horsegpt.crew_terms (crew_id, work_kind) values ($1, 'other')`, [c]);
  eq((await lines(await start(w, SUN, SAT))).map((l) => [l.ot, l.flags]), [[0, ["state_not_listed"]], [5, []], [5, ["state_not_listed"]]], "Texas farm, Washington farm, Texas other");
});

await check("no state picked means no guess: the run can't be approved until it is", async () => {
  const w = await place(null);
  await hours(await worker(w), SUN, [0, 10, 10, 10, 10, 10]);
  const run = await start(w, SUN, SAT);
  eq((await lines(run))[0].flags, ["no_setup"], "flagged");
  await mustFail(`select horsegpt.crew_run_mark($1, 'approved')`, [run], /HG_SETUP/);
  await db.query(`insert into horsegpt.crew_setup (barn_id, work_state, work_kind) values ($1, 'WA', 'farm')`, [w.barn]);
  await mark(run, "refresh");
  eq((await lines(run))[0].extra, 10000, "worked out");
  await mark(run, "approved");
});

await check("a rule an admin changes is used the next time a run is worked out", async () => {
  const w = await place("WA", "farm");
  await hours(await worker(w), SUN, [0, 10, 10, 10, 10, 5]);
  const run = await start(w, SUN, SAT);
  await as("authenticated", w.AD.id);
  const r = await one(`select to_jsonb(x) j from horsegpt.crew_pay_rules x where state = 'WA'`);
  await db.query(`select horsegpt.admin_crew_pay_rule($1, $2, 'State changed it')`, [r.j.id, JSON.stringify({ ...r.j, week_after: 36, times: 2 })]);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.crew_run_mark($1, 'approved')`, [run], /HG_CHANGED/);
  await mark(run, "refresh");
  eq(nums((await lines(run))[0]), [45, 9, 0, 90000, 18000, 108000], "9 over at double");
});

// The same rules written a second way, a quarter hour at a time, against 300 made-up weeks.
function slow(days, r) {
  let reg = 0, ot = 0, dbl = 0;
  const every = days.every((h) => h > 0);
  days.forEach((h, i) => {
    for (let q = 0.25; q <= h; q += 0.25) {
      if (r.seventh_day && every && i === 6) { if (q <= 8) ot += 0.25; else dbl += 0.25; } else if (r.double_after && q > r.double_after) dbl += 0.25;
      else if (r.day_after && q > r.day_after) ot += 0.25;
      else if (r.week_after && reg >= r.week_after) ot += 0.25;
      else reg += 0.25;
    }
  });
  return [ot, dbl];
}
await check("300 made-up weeks agree with a second way of counting, under every rule", async () => {
  await asOwner();
  let seed = 7;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const rules = await rows(`select id, state, work_kind, week_after::float, day_after::float, double_after::float, seventh_day from horsegpt.crew_pay_rules`);
  for (let i = 0; i < 300; i++) {
    const days = Array.from({ length: 7 }, () => (next(6) === 0 ? 0 : (1 + next(64)) / 4));
    const r = rules[i % rules.length];
    const got = (await one(`select horsegpt.crew_week_split($1::numeric[], x) s from horsegpt.crew_pay_rules x where id = $2`, [days, r.id])).s.map(Number);
    eq(got, slow(days, r), `${r.state} ${r.work_kind} ${days}`);
  }
});

// ---------- The first day of the work week is changed ----------
const weekStart = (w, n) => db.query(`update horsegpt.crew_setup set week_starts = $2 where barn_id = $1`, [w.barn, n]);
const changes = async (w) => (await one(`select week_changes j from horsegpt.crew_setup where barn_id = $1`, [w.barn])).j;
await check("a new first day of the week after pay went out: no overtime is paid twice", async () => {
  const w = await place("CA", "farm");
  const c = await worker(w);
  await hours(c, "2026-12-07", [10, 10, 10, 10, 10]);
  const a = await start(w, SUN, SAT);
  eq(nums((await lines(a))[0]), [50, 10, 0, 100000, 10000, 110000], "five days of 10 hours");
  await payOut(a);
  await weekStart(w, 1);
  await hours(c, "2026-12-13", [4]);
  eq(nums((await lines(await start(w, SUN, "2026-12-19")))[0]), [4, 0, 0, 8000, 0, 8000], "4 more hours are 4 hours");
  const [base, next] = await changes(w);
  eq([base.starts, next.starts, (await one(`select extract(dow from $1::date)::int d, $1::date >= current_date later`, [next.from]))], [0, 1, { d: 1, later: true }], "it counts from a Monday that isn't in the past");
  await mustFail(`update horsegpt.crew_setup set week_changes = '[]'`, [], /permission denied/);
});

await check("with nothing paid yet a new first day counts for every week, and changing it back forgets the change", async () => {
  const w = await place("TX", "other");
  const c = await worker(w);
  await hours(c, SUN, [10, 0, 10, 10, 10, 10]);
  await weekStart(w, 1);
  eq(await changes(w), [], "no dates to keep");
  const run = await start(w, SUN, SAT);
  eq((await lines(run))[0].ot, 0, "Monday weeks");
  await payOut(run);
  await weekStart(w, 3);
  eq((await changes(w)).map((x) => x.starts), [1, 3], "one change waiting");
  await weekStart(w, 5);
  eq((await changes(w)).map((x) => x.starts), [1, 5], "the one that never began is gone");
  await weekStart(w, 1);
  eq(await changes(w), [], "back to where it was");
});

await check("the week the first day moves in: 60 made-up changes pay the higher of the two ways, however the paydays fall", async () => {
  let seed = 11;
  const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const day = (n) => new Date(Date.UTC(2026, 11, 6 + n)).toISOString().slice(0, 10);
  let higher = 0;
  for (let i = 0; i < 60; i++) {
    await db.query("savepoint one");
    const [state, kind] = [["TX", "other"], ["CA", "farm"], ["CO", "other"]][i % 3], was = next(7), now = (was + 1 + next(6)) % 7;
    const w = await place(state, kind, now), c = await worker(w), list = Array.from({ length: 28 }, () => (next(4) === 0 ? 0 : 1 + next(13)));
    const from = 7 + ((now + 7) % 7); // day 0 is a Sunday, so this day is a new first day
    await asOwner();
    const r = await one(`select week_after::float, day_after::float, double_after::float, seventh_day from horsegpt.crew_rule_on($1, $2, '2026-12-20')`, [state, kind]);
    await db.query(`update horsegpt.crew_setup set week_changes = $2 where barn_id = $1`, [w.barn, JSON.stringify([{ from: "1900-01-01", starts: was }, { from: day(from), starts: now }])]);
    await as("authenticated", w.O.id);
    // Extra money, in cents, for the days a..b of the week that begins on day f.
    const extra = (f, a, b) => { const [ot, dbl] = slow(Array.from({ length: 7 }, (_, k) => (f + k >= a && f + k <= b ? list[f + k] ?? 0 : 0)), r); return (ot * 0.5 + dbl) * 2000; };
    const old = from - (((now - was + 7) % 7) || 7); // the old week the change cuts short
    let want = 0;
    for (let f = old - 7; f > -7; f -= 7) want += extra(f, f, f + 6);
    for (let f = from + 7; f < 28; f += 7) want += extra(f, f, f + 6);
    const oldFirst = extra(old, old, old + 6) + extra(from, old + 7, from + 6), newFirst = extra(old, old, from - 1) + extra(from, from, from + 6);
    if (oldFirst > newFirst) higher++;
    want += Math.max(oldFirst, newFirst);
    await hours(c, day(0), list);
    const cuts = [next(9), 9 + next(6), 15 + next(8), 27];
    for (const cut of cuts) {
      if (!(await cnt(`select count(*) n from horsegpt.money_work where crew_id = $1 and run_id is null and worked_on <= $2`, [c, day(cut)]))) continue;
      await payOut(await start(w, day(0), day(cut)));
    }
    eq(await cnt(`select coalesce(sum(l.extra_cents), 0) n from horsegpt.crew_run_lines l where l.crew_id = $1`, [c]), want, `${state}, from day ${was} to ${now}, paid through ${cuts}, hours ${list}`);
    await asOwner();
    await db.query("rollback to savepoint one");
  }
  if (higher < 5) throw new Error(`the old week won only ${higher} times, so this shows too little`);
});

await finish();
