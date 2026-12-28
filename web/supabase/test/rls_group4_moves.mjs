// Every way to move or change a repeating chore: whatever was done before and is done after, each planned day leaves one bill, one care record and one set
// of points, never two and never none. The item here is a chore with a client, a price, a photo rule and points that also writes a medication record.
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { one, rows } from "./harness/barn_care-helpers.mjs";
import { call, chore, ranch } from "./harness/barn-app-helpers.mjs";

const TZ = "America/Chicago", FIRST = 7, LAST = 11, D = 9; // A daily chore, Monday Dec 7 to Friday Dec 11 2026. The day that is moved or changed is Wednesday.
const at = async (n, clock = "09:00") => { await asOwner(); return (await one("select ($1::timestamp at time zone $2) t", [`2026-12-${String(n).padStart(2, "0")} ${clock}`, TZ])).t.toISOString(); };
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
const PLAN = { repeat_freq: "daily", repeat_interval: 1, repeat_until: `2026-12-${LAST}` };

async function start(clock = "09:00", plan = PLAN) {
  const w = await ranch();
  const id = await chore(w.O, w, { ...plan, starts_at: await at(FIRST, clock), tz: TZ, animal_id: w.dash, area_code: "health", record_kind: "medication_dose" },
    { client_user_id: w.C.id, charge_cents: 900, needs_photo: true, for_kids: true, points: 5 });
  return { w, id };
}
const list = async ({ w }) => (await call(w.O, "select event_id, occurs_at, original_at, status from horsegpt.calendar_range($1, $2, $3) where title = 'Clean stalls' order by occurs_at, original_at", [await at(1), await at(28), w.barn]));
// Each check is one transaction, where everything would happen at the very same moment. Between two taps a minute goes by here, as it does for a person.
async function later({ w }) {
  await asOwner(); await db.query("set local session_replication_role = replica");
  const mine = "event_id in (select id from horsegpt.calendar_events where barn_id = $1)";
  await db.query(`update horsegpt.calendar_occurrences set done_at = done_at - interval '1 minute' where ${mine}`, [w.barn]);
  await db.query("update horsegpt.calendar_events set created_at = created_at - interval '1 minute', done_at = done_at - interval '1 minute' where barn_id = $1", [w.barn]);
  await db.query("update horsegpt.care_records set created_at = created_at - interval '1 minute' where animal_id = $1", [w.dash]);
  await db.query("set local session_replication_role = origin");
}
const tap = async (s, sql, params) => { await later(s); return call(s.w.O, sql, params); };
const act = (s, id, when, what, to = null) => tap(s, "select horsegpt.calendar_complete($1, $2, $3, $4)", [id, when, what, to]);
const done = (s, id, when) => tap(s, "select horsegpt.chore_report($1, $2, 'done', null, $3)", [id, when, `barn/${s.w.barn}/sample.jpg`]);
const back = (s, id, when) => tap(s, "select horsegpt.chore_reopen($1, $2)", [id, when]);
const save = async (s, id, when, scope, starts, more = {}) => (await tap(s, "select horsegpt.calendar_save($1, $2, $3, $4::jsonb) id", [id, when, scope, JSON.stringify({
  title: "Clean stalls", area_code: "health", starts_at: starts, ends_at: null, all_day: false, tz: TZ, ...PLAN, visibility: "shared", barn_id: s.w.barn, assignees: [], horses: [s.w.dash], ...more })]))[0].id;
const wrote = async (s) => {
  await asOwner();
  const r = await one(`select (select count(*)::int from horsegpt.barn_charges where barn_id = $1) bills, (select count(*)::int from horsegpt.care_records where animal_id = $2 and kind = 'medication_dose') doses,
    (select coalesce(sum(points), 0)::int from horsegpt.chore_reports where barn_id = $1) points, (select count(*)::int from horsegpt.chore_reports where barn_id = $1 and photo_path is not null) photos`, [s.w.barn, s.w.dash]);
  return [r.bills, r.doses, r.points / 5, r.photos];
};
/** What a person does with the list in front of them: everything that is still open is marked done, twice. */
async function finishAll(s) {
  for (let i = 0; i < 2; i++) for (const x of (await list(s)).filter((y) => y.status === "open")) await done(s, x.event_id, x.original_at);
  const left = (await list(s)).filter((x) => x.status === "open");
  same(left.length, 0, "items still open after Done on all");
}
const each = (n) => [n, n, n, n];

const MOVES = { "the next day, same time": [10, "09:00"], "the day before, same time": [8, "09:00"], "two days later, same time": [11, "09:00"], "the next day, another time": [10, "15:00"], "later the same day": [9, "15:00"], "outside the plan": [20, "09:00"] };
const BEFORE = {
  "nothing done": async () => {}, "that day done": async (s) => done(s, s.id, await at(D)), "the other day done": async (s, n) => (n <= LAST ? done(s, s.id, await at(n)) : null),
  "both done": async (s, n) => { await done(s, s.id, await at(D)); if (n <= LAST && n !== D) await done(s, s.id, await at(n)); },
};
for (const [name, [n, clock]] of Object.entries(MOVES)) for (const [was, before] of Object.entries(BEFORE))
  await check(`moved to ${name}, ${was}: five days, five of everything`, async () => {
    const s = await start(); await before(s, n);
    await act(s, s.id, await at(D), "move", await at(n, clock));
    same((await list(s)).length, 5, "days on the calendar");
    await finishAll(s);
    same(await wrote(s), each(5), "bills, doses, points, photos");
  });

await check("a day moved onto another: each can be put back, skipped and moved without touching the other", async () => {
  const s = await start(), mine = await at(D), other = await at(D + 1);
  await act(s, s.id, mine, "move", other);
  const state = async () => { await asOwner(); return (await rows("select occurs_at, status from horsegpt.calendar_occurrences where event_id = $1 and status <> 'open' order by occurs_at", [s.id])).map((x) => `${x.occurs_at.toISOString()} ${x.status}`); };
  await done(s, s.id, other); same(await state(), [`${other} done`], "the day's own done"); same(await wrote(s), each(1), "after one");
  await done(s, s.id, mine); same(await wrote(s), each(2), "after both");
  await back(s, s.id, other); same(await state(), [`${mine} done`], "the day's own put back"); same(await wrote(s), each(1), "after putting one back");
  await act(s, s.id, other, "skip"); same(await state(), [`${mine} done`, `${other} skipped`], "the day's own skipped");
  await back(s, s.id, mine); same(await wrote(s), each(0), "after putting the moved one back");
  await act(s, s.id, other, "reopen"); await act(s, s.id, other, "move", await at(D + 2)); await act(s, s.id, mine, "skip");
  same((await list(s)).map((x) => `${x.occurs_at.toISOString()} ${x.original_at.toISOString()} ${x.status}`).sort(),
    [`${await at(7)} ${await at(7)} open`, `${await at(8)} ${await at(8)} open`, `${other} ${mine} skipped`, `${await at(11)} ${other} open`, `${await at(11)} ${await at(11)} open`].sort(), "the calendar");
  await finishAll(s); same(await wrote(s), each(4), "four done, one skipped");
});

await check("two days moved onto the same time, and two that trade places, are all counted", async () => {
  const s = await start();
  await act(s, s.id, await at(8), "move", await at(10)); await act(s, s.id, await at(9), "move", await at(10));
  await finishAll(s); same(await wrote(s), each(5), "three at one time");
  const t = await start();
  await act(t, t.id, await at(8), "move", await at(9)); await act(t, t.id, await at(9), "move", await at(8));
  await finishAll(t); same(await wrote(t), each(5), "traded places");
});

await check("the page of a planned date shows that date; an alert's date that is only a moved one finds the day behind it", async () => {
  const s = await start(), page = async (when) => { const r = (await call(s.w.O, "select horsegpt.calendar_item($1, $2) r", [s.id, when]))[0].r; return [new Date(r.occurs_at).toISOString(), new Date(r.at).toISOString(), r.moved]; };
  await act(s, s.id, await at(D), "move", await at(D + 1)); await act(s, s.id, await at(8), "move", await at(8, "16:00"));
  same(await page(await at(D + 1)), [await at(D + 1), await at(D + 1), false], "the day's own"); same(await page(await at(D)), [await at(D), await at(D + 1), true], "the moved one");
  same(await page(await at(8, "16:00")), [await at(8), await at(8, "16:00"), true], "a time no plan has");
});

// Changes to the item itself. What was done stays done, so it is not offered, billed, logged or given points a second time.
const TIMES = { "the same time": "09:00", "a later time": "17:00", "past 6 PM": "19:00" };
for (const scope of ["one", "from", "all"]) for (const [name, clock] of Object.entries(TIMES)) for (const was of ["nothing done", "that day done", "the days up to it done", "all done", "that day moved onto the next", "that day moved onto the next, done"])
  await check(`changed to ${name}, scope ${scope}, ${was}: five days, five of everything`, async () => {
    const s = await start(), day = await at(D);
    if (was.startsWith("that day moved")) await act(s, s.id, day, "move", await at(D + 1));
    if (/(^| )that day done|, done$/.test(was)) await done(s, s.id, day);
    if (was === "the days up to it done") for (const n of [7, 8, 9]) await done(s, s.id, await at(n));
    if (was === "all done") for (const n of [7, 8, 9, 10, 11]) await done(s, s.id, await at(n));
    const n = await save(s, s.id, day, scope, await at(scope === "all" ? FIRST : D, clock), scope === "one" ? { repeat_freq: "none", repeat_until: null } : {});
    if (scope !== "all" && n === s.id) throw new Error("no new item was made");
    const open = (await list(s)).filter((x) => x.status === "open").length;
    same(open, { "nothing done": 5, "that day done": 4, "the days up to it done": 2, "all done": 0, "that day moved onto the next": 5, "that day moved onto the next, done": 4 }[was], "days still to do");
    await finishAll(s);
    same(await wrote(s), each(5), "bills, doses, points, photos");
  });

for (const scope of ["one", "from", "all"])
  await check(`done, changed to another time (${scope}), then not done after all: the bill, the dose, the points and the photo all go back, and Done writes them once`, async () => {
    const s = await start(), day = await at(D), later = await at(D, "17:00");
    await done(s, s.id, day);
    const n = await save(s, s.id, day, scope, await at(scope === "all" ? FIRST : D, "17:00"));
    await back(s, n, later);
    same(await wrote(s), each(0), "after putting it back");
    await done(s, n, later);
    same(await wrote(s), each(1), "after Done");
  });

await check("a chore that comes up once: done, moved to another day in the form, put back and done again counts once", async () => {
  const s = await start("09:00", { repeat_freq: "none" }), to = await at(D, "10:00"), plain = { repeat_freq: "none", repeat_until: null };
  await done(s, s.id, await at(FIRST));
  await save(s, s.id, await at(FIRST), "all", to, plain);
  same((await list(s)).map((x) => x.status), ["done"], "still done");
  await back(s, s.id, to); same(await wrote(s), each(0), "after putting it back");
  await done(s, s.id, to); same(await wrote(s), each(1), "after Done");
});

await check("this day onward, made into a chore that comes up once: a done day stays done", async () => {
  const s = await start(), day = await at(D), plain = { repeat_freq: "none", repeat_until: null };
  await done(s, s.id, day);
  const n = await save(s, s.id, day, "from", await at(D, "17:00"), plain);
  await finishAll(s); same(await wrote(s), each(3), "Monday, Tuesday and the done Wednesday");
  await back(s, n, await at(D, "17:00")); same(await wrote(s), each(2), "Wednesday put back");
});

await check("days skipped on purpose stay skipped when the time changes, and started ones stay started", async () => {
  for (const scope of ["from", "all"]) {
    const s = await start(), thu = await at(10);
    await act(s, s.id, thu, "skip"); await call(s.w.O, "select horsegpt.chore_report($1, $2, 'doing')", [s.id, await at(D)]);
    const n = await save(s, s.id, await at(D), scope, await at(scope === "all" ? FIRST : D, "17:00"));
    same((await list(s)).map((x) => x.status), ["open", "open", "open", "skipped", "open"], `days, ${scope}`);
    await asOwner();
    same((await rows("select event_id, occurs_at, state from horsegpt.chore_reports where barn_id = $1", [s.w.barn])), [{ event_id: n, occurs_at: new Date(await at(D, "17:00")), state: "doing" }], "started");
  }
});

await check("changed again and again, from another time zone too: still one of everything", async () => {
  const s = await start("22:45"), day = await at(D, "22:45");
  for (const n of [7, 8, 9]) await done(s, s.id, await at(n, "22:45"));
  let id = await save(s, s.id, day, "from", await at(D, "23:15"), { tz: "America/New_York", repeat_until: "2026-12-12" });
  id = await save(s, id, await at(D, "23:15"), "all", await at(D, "21:15"), { tz: "America/New_York", repeat_until: "2026-12-11" });
  id = await save(s, id, await at(D, "21:15"), "all", await at(D, "08:00"));
  same((await list(s)).filter((x) => x.status === "open").length, 2, "days still to do");
  await finishAll(s); same(await wrote(s), each(5), "bills, doses, points, photos");
});

await check("a weekly chore done and then moved to another weekday from there on: the done one stays as it was, the new day is its own", async () => {
  const s = await start("09:00", { repeat_freq: "weekly", repeat_until: "2026-12-22" }), mon = await at(14);
  await done(s, s.id, mon);
  await save(s, s.id, mon, "from", await at(15), { repeat_freq: "weekly", repeat_until: "2026-12-22" });
  await finishAll(s); same(await wrote(s), each(4), "Dec 7, 14, 15 and 22");
});

await check("a medication every 8 hours: given doses stay given when the first time changes, and are logged once", async () => {
  const plan = { repeat_freq: "hourly", repeat_interval: 8, repeat_until: "2026-12-10" };
  for (const [scope, clock] of [["all", "10:00"], ["all", "17:00"], ["from", "10:00"]]) {
    const s = await start("01:00", plan), all = (await list(s)).length;
    for (const c of ["01:00", "09:00", "17:00"]) await done(s, s.id, await at(D - 1, c));
    const n = await save(s, s.id, await at(D - 1, "09:00"), scope, await at(scope === "all" ? FIRST : D - 1, scope === "all" ? { "10:00": "02:00", "17:00": "09:00" }[clock] : clock), plan);
    same((await list(s)).filter((x) => x.status === "done").length, 3, `given, ${scope} to ${clock}`);
    await finishAll(s);
    const now = (await list(s)).length;
    if (Math.abs(now - all) > 1) throw new Error(`${now} doses on the calendar, ${all} before`);
    // A chore that comes up more than once a day bills its client once a day.
    const days = [...new Set((await list(s)).map((x) => new Date(x.original_at).toLocaleDateString("en-CA", { timeZone: TZ })))].length;
    same(await wrote(s), [days, now, now, now], `bills for each day, then doses, points, photos, ${scope} to ${clock}`);
    await back(s, n, await at(D - 1, clock)); same(await wrote(s), [days, now - 1, now - 1, now - 1], "one put back: the day still has its bill");
    const sameDay = (await list(s)).filter((x) => x.status === "done" && x.original_at >= new Date("2026-12-08T06:00:00Z") && x.original_at < new Date("2026-12-09T06:00:00Z"));
    for (const x of sameDay) await back(s, x.event_id, x.original_at);
    same((await wrote(s))[0], days - 1, "the whole day put back: no bill for it");
    await finishAll(s); same(await wrote(s), [days, now, now, now], "done again");
  }
});

await check("every 8 hours: changing one time of a day, or from the second one on, leaves the others of that day and its one bill", async () => {
  const plan = { repeat_freq: "hourly", repeat_interval: 8, repeat_until: "2026-12-08" };
  for (const scope of ["one", "from"]) for (const first of ["new", "old"]) {
    const s = await start("01:00", plan), mid = await at(D - 1, "09:00"), all = (await list(s)).length;
    const n = await save(s, s.id, mid, scope, await at(D - 1, "10:00"), plan);
    const shown = (await list(s)).filter((x) => x.status === "open");
    same([shown.length, shown.filter((x) => x.event_id === n).length], [all, scope === "one" ? 1 : 2], `still to do, ${scope}`);
    if (first === "new") for (const x of shown.filter((y) => y.event_id === n)) await done(s, n, x.original_at);
    await finishAll(s); same(await wrote(s), [2, all, all, all], `two days, ${scope}, the ${first} item first`);
    await back(s, n, await at(D - 1, "10:00")); same(await wrote(s), [2, all - 1, all - 1, all - 1], "one put back");
    await finishAll(s); same(await wrote(s), [2, all, all, all], "done again");
  }
});

await check("one time of something that comes up every hour can be put back after a change without taking another one's record", async () => {
  const plan = { repeat_freq: "hourly", repeat_interval: 8, repeat_until: "2026-12-08" }, s = await start("01:00", plan);
  await done(s, s.id, await at(FIRST, "09:00"));
  await save(s, s.id, await at(FIRST, "09:00"), "all", await at(FIRST, "09:00"), plan);
  await done(s, s.id, await at(FIRST, "09:00")); same((await wrote(s))[1], 2, "two given");
  await back(s, s.id, await at(FIRST, "17:00")); await asOwner();
  same((await rows("select details ->> 'scheduled_for' f from horsegpt.care_records where animal_id = $1", [s.w.dash])).length, 1, "records left");
  same((await rows("select o.occurs_at from horsegpt.calendar_occurrences o join horsegpt.care_records r on r.id = o.record_id where o.event_id = $1 and o.status = 'done'", [s.id])).length, 1, "the one still given has its record");
});

await check("half the horses done, then the day changed on its own and put back: the rest item goes too, so nobody is dosed or logged twice", async () => {
  for (const scope of ["one", "from"]) {
    const s = await start(), day = await at(D);
    await asOwner(); const pip = (await one("insert into horsegpt.animals (owner_id, name) values ($1, 'Pip') returning id", [s.w.O.id])).id;
    await db.query("insert into horsegpt.calendar_event_animals (event_id, animal_id) values ($1, $2)", [s.id, pip]);
    await db.query("update horsegpt.chore_details set needs_photo = false where event_id = $1", [s.id]);
    const given = async () => { await asOwner(); return (await one("select count(*)::int n from horsegpt.care_records where animal_id = any ($1) and kind = 'medication_dose'", [[s.w.dash, pip]])).n; };
    await tap(s, "select horsegpt.calendar_complete($1, $2, 'done', null, null, $3::jsonb)", [s.id, day, JSON.stringify({ horses: [s.w.dash] })]);
    const n = await save(s, s.id, day, scope, day, { horses: [s.w.dash, pip], repeat_freq: "none", repeat_until: null });
    same(await given(), 1, "one horse done"); await back(s, n, day); same(await given(), 0, "put back");
    const open = (await list(s)).filter((x) => x.status === "open" && x.original_at.toISOString() === day);
    same(open.map((x) => x.event_id), [n], "one item for the day");
  }
});

await check("title changed this day onward: a moved day stays where it was moved, and nothing is lost", async () => {
  const s = await start(), day = await at(D);
  await act(s, s.id, day, "move", await at(D + 1)); await act(s, s.id, await at(11), "move", await at(12));
  const was = (await list(s)).map((x) => x.occurs_at.toISOString());
  await save(s, s.id, day, "from", day);
  same((await list(s)).map((x) => x.occurs_at.toISOString()), was, "the calendar");
  await finishAll(s); same(await wrote(s), each(5), "bills, doses, points, photos");
});

await check("the time changed in Barn's own list: done days stay done, and a moved day can still be done", async () => {
  const s = await start();
  await done(s, s.id, await at(8)); await act(s, s.id, await at(D), "move", await at(D + 1));
  await call(s.w.O, "update horsegpt.calendar_events set starts_at = $2 where id = $1", [s.id, await at(FIRST, "16:00")]);
  same((await list(s)).map((x) => x.status), ["open", "done", "open", "open", "open"], "days");
  await finishAll(s); same(await wrote(s), each(5), "bills, doses, points, photos");
});

await check("an alert for two days at one time: Done on it marks an open one, and the other still rings and is found", async () => {
  const s = await start(), mine = await at(D), other = await at(D + 1);
  await act(s, s.id, mine, "move", other);
  const about = async () => { await asOwner(); return (await one("select horsegpt._alert_date($1, $2) d", [s.id, other])).d.toISOString(); };
  same(await about(), other, "both open");
  await asOwner();
  await db.query("insert into horsegpt.care_notifications (user_id, kind, channel, event_id, occurs_at, title, due_at, status) values ($1, 'care_due', 'app', $2, $3, 'Clean stalls', now(), 'due')", [s.w.O.id, s.id, other]);
  const mineNow = async () => (await call(s.w.O, "select planned_at from horsegpt.my_alert_dates()")).map((x) => x.planned_at.toISOString());
  same(await mineNow(), [other], "the alert's date");
  await done(s, s.id, other);
  same([await about(), await mineNow()], [mine, [mine]], "the day's own done");
  same(await call(s.w.C, "select * from horsegpt.my_alert_dates()"), [], "somebody else's alerts");
  await done(s, s.id, mine);
  same(await mineNow(), [], "both done: the alert is gone");
});

await finish();
