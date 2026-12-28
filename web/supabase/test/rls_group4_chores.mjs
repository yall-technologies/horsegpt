// A chore is the same chore on the calendar and in Barn Manager: changing one day of it, or this day onward, keeps its price, client, photo rule and points,
// and Done bills once whichever screen it was tapped on, by the day at the barn (20261226209100).
import { asOwner, check, db, finish, mustFail, as } from "./harness/rls-harness.mjs";
import { one } from "./harness/barn_care-helpers.mjs";
import { call, chore, ranch, setSwitch } from "./harness/barn-app-helpers.mjs";

const day = (n) => `2026-12-${n}T14:00:00Z`;
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
const PRICED = (w) => ({ client_user_id: w.C.id, charge_cents: 900, needs_photo: true, for_kids: true, points: 5, count_total: 12, place_id: w.stall, for_title: "Barn hand", animal_id: w.dash });
const KEPT = "client_user_id, charge_cents::int, needs_photo, for_kids, points, count_total, place_id, for_title, animal_id, barn_id";
const details = async (id) => { await asOwner(); return one(`select ${KEPT} from horsegpt.chore_details where event_id = $1`, [id]); };
const bills = async (w) => { await asOwner(); return (await db.query("select on_date::text d, cents::int c, from_id from horsegpt.barn_charges where barn_id = $1 order by on_date, created_at", [w.barn])).rows; };
const days = async (w) => (await bills(w)).map((b) => `${b.d.slice(-2)}:${b.c}`);
const form = (w, at, more = {}) => JSON.stringify({ title: "Clean stalls, back barn", area_code: "barn", starts_at: at, ends_at: null, all_day: false, tz: "UTC", repeat_freq: "daily", repeat_interval: 1, visibility: "shared", barn_id: w.barn, assignees: [], horses: [], ...more });
const save = async (who, w, id, at, scope, more) => (await call(who, "select horsegpt.calendar_save($1, $2, $3, $4::jsonb) id", [id, at, scope, form(w, at, more)]))[0].id;
const calendar = async (who, id, at, what = "done", extra = {}) => (await call(who, "select horsegpt.calendar_complete($1, $2, $3, null, null, $4::jsonb) r", [id, at, what, JSON.stringify(extra)]))[0].r;
const barnDone = (who, w, id, at) => call(who, "select horsegpt.chore_report($1, $2, 'done', null, $3)", [id, at, `barn/${w.barn}/sample.jpg`]);
const refused = async (who, sql, params, rx) => { await as("authenticated", who.id); await mustFail(sql, params, rx); };
const COMPLETE = "select horsegpt.calendar_complete($1, $2, 'done', null, null, $3::jsonb)";

for (const [scope, at] of [["one", day(27)], ["from", day(28)]])
  await check(`changing a repeating chore with a price, ${scope === "one" ? "one day only" : "this day onward"}: the new one keeps everything Barn knows about it, asks for the photo and bills the client`, async () => {
    const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, PRICED(w)), before = await details(id);
    const n = await save(w.O, w, id, at, scope);
    if (n === id) throw new Error("no new item was made");
    same(await details(n), before, "what the new chore keeps");
    same(await details(id), before, "what the old chore keeps");
    await refused(w.O, "select horsegpt.chore_report($1, $2, 'done')", [n, at], /HG_PHOTO/);
    await barnDone(w.O, w, n, at);
    same(await bills(w), [{ d: at.slice(0, 10), c: 900, from_id: n }], "the bill");
  });

await check("a chore without a price keeps its photo rule and points too, and bills nobody", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { needs_photo: true, for_kids: true, points: 3 });
  const n = await save(w.O, w, id, day(27), "one"), d = await details(n);
  same([d.needs_photo, d.points, d.charge_cents], [true, 3, null], "what it keeps");
  await barnDone(w.O, w, n, day(27));
  same(await days(w), [], "bills");
});

await check("a chore without anything extra gets nothing extra", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" });
  same((await details(await save(w.O, w, id, day(27), "one"))) ?? null, null, "details");
});

await check("days that were billed already are not billed again after a change", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { client_user_id: w.C.id, charge_cents: 900 });
  for (const n of [26, 27, 28]) await calendar(w.O, id, day(n));
  const only = await save(w.O, w, id, day(27), "one");
  await calendar(w.O, only, day(27));
  same(await days(w), ["26:900", "27:900", "28:900"], "after one day");
  const later = await save(w.O, w, id, day(28), "from");
  await calendar(w.O, later, day(28));
  await calendar(w.O, later, day(29));
  same(await days(w), ["26:900", "27:900", "28:900", "29:900"], "after this day onward");
});

await check("the same day can't be changed on its own twice, so one day never leaves two priced chores", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { client_user_id: w.C.id, charge_cents: 900 });
  await save(w.O, w, id, day(27), "one");
  await refused(w.O, "select horsegpt.calendar_save($1, $2, 'one', $3::jsonb)", [id, day(27), form(w, day(27))], /HG_CHANGED/);
  await save(w.O, w, id, day(28), "one");
});

await check("staff without money access: one day keeps its price unseen; how often it comes up stays closed to them", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { client_user_id: w.C.id, charge_cents: 900 });
  const n = await save(w.S, w, id, day(27), "one");
  same((await details(n)).charge_cents, 900, "price");
  same((await call(w.S, "select * from horsegpt.barn_prices($1)", [w.barn])).length, 0, "prices staff can read");
  await refused(w.S, "select horsegpt.calendar_save($1, $2, 'from', $3::jsonb)", [id, day(28), form(w, day(28))], /HG_NOT_ALLOWED/);
  await refused(w.S, "select horsegpt.calendar_save($1, $2, 'one', $3::jsonb)", [n, day(27), form(w, day(27))], /HG_NOT_ALLOWED/);
});

await check("a chore that comes back some days after it is done: the next one keeps its price, and only money access can bring it closer", async () => {
  const w = await ranch(), make = () => chore(w.O, w, { repeat_after_done_days: 30 }, { client_user_id: w.C.id, charge_cents: 900, needs_photo: false, points: 2 });
  const a = await calendar(w.S, await make(), day(26));
  same((await details(a.next_event_id)).charge_cents, 900, "price of the next one");
  const id = await make(), soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10), far = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  await refused(w.S, COMPLETE, [id, day(26), JSON.stringify({ next_on: soon })], /HG_NOT_ALLOWED/);
  same((await details((await calendar(w.S, id, day(26), "done", { next_on: far })).next_event_id)).charge_cents, 900, "price of a later one");
  same((await details((await calendar(w.O, await make(), day(26), "done", { next_on: soon })).next_event_id)).charge_cents, 900, "price of a sooner one, by the owner");
});

await check("Done on the calendar does what Done in Barn does: the bill, the report and the points", async () => {
  const w = await ranch(), more = { client_user_id: w.C.id, charge_cents: 900, for_kids: true, points: 5 };
  const got = [];
  for (const tap of [(id) => calendar(w.S, id, day(26)), (id) => call(w.S, "select horsegpt.chore_report($1, $2, 'done')", [id, day(26)])]) {
    const id = await chore(w.O, w, { repeat_freq: "daily" }, more);
    await tap(id);
    await asOwner();
    got.push([(await db.query("select client_user_id, cents::int, on_date::text, description, from_kind, created_by from horsegpt.barn_charges where from_id = $1", [id])).rows,
      (await db.query("select occurs_at, user_id, state, points from horsegpt.chore_reports where event_id = $1", [id])).rows]);
  }
  same(got[0], got[1], "calendar and Barn");
  same([got[0][0].length, got[0][0][0].cents, got[0][1][0].points], [1, 900, 5], "one bill, its price, the points");
});

await check("one date is billed once, however often and wherever Done is tapped, also when it was moved", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { client_user_id: w.C.id, charge_cents: 900 });
  await calendar(w.O, id, day(26)); await barnDone(w.S, w, id, day(26)); await calendar(w.S, id, day(26));
  await barnDone(w.S, w, id, day(27)); await calendar(w.O, id, day(27));
  same(await days(w), ["26:900", "27:900"], "two days");
  await call(w.O, "select horsegpt.calendar_complete($1, $2, 'move', '2026-12-29T18:00:00Z')", [id, day(28)]);
  await calendar(w.O, id, "2026-12-29T18:00:00Z"); await barnDone(w.S, w, id, "2026-12-29T18:00:00Z"); await barnDone(w.S, w, id, day(28));
  same((await bills(w)).length, 3, "bills after the moved day");
});

await check("putting it back on either screen takes the open charge, the report and the points back; one on an invoice stays, and isn't billed again", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { client_user_id: w.C.id, charge_cents: 900, for_kids: true, points: 5 });
  const reports = async () => { await asOwner(); return (await db.query("select 1 from horsegpt.chore_reports where event_id = $1", [id])).rows.length; };
  await barnDone(w.S, w, id, day(26)); await calendar(w.S, id, day(26), "reopen");
  same([await days(w), await reports()], [[], 0], "done in Barn, put back on the calendar");
  await calendar(w.S, id, day(26)); await call(w.S, "select horsegpt.chore_reopen($1, $2)", [id, day(26)]);
  same([await days(w), await reports()], [[], 0], "done on the calendar, put back in Barn");
  await calendar(w.S, id, day(26));
  await call(w.O, "select horsegpt.barn_charges_bill($1, $2, '2026-12-01')", [w.barn, w.C.id]);
  await calendar(w.S, id, day(26), "reopen"); await calendar(w.S, id, day(26));
  same(await days(w), ["26:900"], "on an invoice");
});

await check("the photo rule holds on the calendar too, and says where to add the photo", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, { needs_photo: true });
  await refused(w.O, COMPLETE, [id, day(26), "{}"], /HG_PHOTO: .*in Barn/);
  await calendar(w.O, id, day(26), "skip");
  await barnDone(w.S, w, id, day(27));
});

await check("half the horses done: the client pays once, not again for the rest", async () => {
  const w = await ranch(), id = await chore(w.O, w, { animal_id: w.dash }, { client_user_id: w.C.id, charge_cents: 900, needs_photo: false, points: 4, for_kids: true });
  await asOwner();
  await db.query("insert into horsegpt.calendar_event_animals (event_id, animal_id) values ($1, $2) on conflict do nothing", [id, w.rio]);
  const r = await calendar(w.O, id, day(26), "done", { horses: [w.dash] });
  await calendar(w.O, r.rest_event_id, day(26));
  same(await days(w), ["26:900"], "bills");
  same((await details(r.rest_event_id)).points, 0, "points of the rest");
});

await check("a chore outside any barn, and one taken to another barn, bill nobody", async () => {
  const w = await ranch(), id = await chore(w.O, w, {}, { client_user_id: w.C.id, charge_cents: 900 });
  await call(w.O, "update horsegpt.calendar_events set barn_id = null where id = $1", [id]);
  await calendar(w.O, id, day(26));
  same(await days(w), [], "bills");
});

// The day at the barn. In Chicago the UTC day changes at 6 PM in winter and 7 PM in summer, so evening chores cross it.
const TZ = "America/Chicago";
const local = async (d, clock) => { await asOwner(); return (await one("select ($1::timestamp at time zone $2) t", [`${d} ${clock}`, TZ])).t.toISOString(); };
const dates = async (w) => (await bills(w)).map((b) => b.d);
const evening = async (w, d, clock) => { const starts_at = await local(d, clock); return chore(w.O, w, { repeat_freq: "daily", starts_at, tz: TZ }, { client_user_id: w.C.id, charge_cents: 900 }); };
const CASES = [["17:00", "19:00"], ["19:00", "17:00"], ["17:00", "17:30"], ["08:00", "09:00"], ["19:00", "20:00"]];

for (const scope of ["one", "from", "all"]) for (const [was, now] of CASES)
  await check(`time changed from ${was} to ${now} after Done, scope ${scope}: that evening keeps its one bill, and the next one gets its own`, async () => {
    const w = await ranch(), id = await evening(w, "2026-12-26", was), old = await local("2026-12-27", was), from = scope === "all" ? "2026-12-26" : "2026-12-27";
    await calendar(w.O, id, old);
    same(await dates(w), ["2026-12-27"], "the bill's day");
    const n = await save(w.O, w, id, await local(from, was), scope, { starts_at: await local(from, now), tz: TZ });
    await calendar(w.O, scope === "one" ? id : n, await local("2026-12-28", scope === "one" ? was : now));
    same(await dates(w), ["2026-12-27", "2026-12-28"], "the next evening done, the first left alone");
    const again = await local("2026-12-27", now);
    await calendar(w.O, n, again); await barnDone(w.S, w, n, again);
    same(await dates(w), ["2026-12-27", "2026-12-28"], "the same evening done again");
  });

for (const [name, sat, sun, mon] of [["starts", "2027-03-13", "2027-03-14", "2027-03-15"], ["ends", "2027-11-06", "2027-11-07", "2027-11-08"]])
  await check(`the weekend summer time ${name}: an evening chore bills each evening once, on its own day, also after a time change`, async () => {
    const w = await ranch(), id = await evening(w, sat, "18:30");
    for (const d of [sat, sun, mon]) await calendar(w.O, id, await local(d, "18:30"));
    same(await dates(w), [sat, sun, mon], "bills");
    const n = await save(w.O, w, id, await local(sun, "18:30"), "from", { starts_at: await local(sun, "17:30"), tz: TZ });
    for (const d of [sun, mon]) await calendar(w.O, n, await local(d, "17:30"));
    same(await dates(w), [sat, sun, mon], "bills after the change");
  });

await check("not done after all in the evening takes that evening's bill back, on both screens, and no other", async () => {
  const w = await ranch(), id = await evening(w, "2026-12-26", "19:00"), a = await local("2026-12-26", "19:00"), b = await local("2026-12-27", "19:00");
  await calendar(w.O, id, a); await calendar(w.O, id, b); await calendar(w.O, id, b, "reopen");
  same(await dates(w), ["2026-12-26"], "calendar");
  await calendar(w.O, id, b); await call(w.O, "select horsegpt.chore_reopen($1, $2)", [id, a]);
  same(await dates(w), ["2026-12-27"], "Barn");
});

await check("a chore keeps the time zone it was made in, so a change from another time zone near midnight doesn't bill the evening again", async () => {
  const w = await ranch(), id = await evening(w, "2026-12-26", "22:45"), at = await local("2026-12-27", "22:45"), to = await local("2026-12-27", "23:15");
  await calendar(w.O, id, at);
  const n = await save(w.O, w, id, at, "from", { starts_at: to, tz: "America/New_York" });
  await calendar(w.O, n, to); await calendar(w.O, n, await local("2026-12-28", "23:15"));
  same(await dates(w), ["2026-12-27", "2026-12-28"], "bills");
  await db.query("update horsegpt.chore_details set tz = 'Asia/Tokyo' where event_id = $1", [n]);
  same((await one("select tz from horsegpt.chore_details where event_id = $1", [n])).tz, TZ, "the zone it keeps");
});

await check("a kid's evening chores count on the days they were done", async () => {
  const w = await ranch(), starts_at = await local("2026-12-26", "19:00");
  const id = await chore(w.O, w, { repeat_freq: "daily", starts_at, tz: TZ }, { for_kids: true, points: 5 });
  await calendar(w.S, id, starts_at);
  await setSwitch("barn_kid_chores", true);
  const [s] = await call(w.O, "select last_on::text, days::text[] from horsegpt.barn_kid_scores($1)", [w.barn]);
  same(s, { last_on: "2026-12-26", days: ["2026-12-26"] }, "days");
});

// A day that was changed on its own: the item in its place is the one to do and to bill.
const HG = /HG_CHANGED/, ACT = "select horsegpt.calendar_complete($1, $2, $3, $4)", PLAIN = (w) => ({ client_user_id: w.C.id, charge_cents: 900 });
const mark = (w, id, status) => call(w.O, "update horsegpt.calendar_events set status = $2 where id = $1", [id, status]);

await check("a day that was changed on its own can't be put back, done or moved while its new item is there, on either screen", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, PLAIN(w)), n = await save(w.O, w, id, day(27), "one");
  const closed = async () => {
    for (const [what, to] of [["reopen", null], ["done", null], ["move", day(29)]]) await refused(w.O, ACT, [id, day(27), what, to], HG);
    await refused(w.O, "select horsegpt.chore_report($1, $2, 'done')", [id, day(27)], HG);
    await refused(w.O, "select horsegpt.chore_reopen($1, $2)", [id, day(27)], HG);
  };
  await closed(); await calendar(w.O, n, day(27)); await closed(); await calendar(w.O, id, day(27), "skip"); await closed();
  same(await days(w), ["27:900"], "bills");
  const page = async (at) => (await call(w.O, "select horsegpt.calendar_item($1, $2) r", [id, at]))[0].r;
  same([(await page(day(27))).status, (await page(day(27))).replaced, (await page(day(28))).replaced], ["skipped", { id: n }, null], "what the page says");
});

await check("once the new item is taken off the calendar the day can be put back; what was billed isn't billed again", async () => {
  const w = await ranch(), id = await chore(w.O, w, { repeat_freq: "daily" }, PLAIN(w)), a = await save(w.O, w, id, day(27), "one");
  await save(w.O, w, id, day(28), "one"); // another day's own item says nothing about this day
  await mark(w, a, "cancelled"); await calendar(w.O, id, day(27), "reopen"); await calendar(w.O, id, day(27));
  same(await days(w), ["27:900"], "put back and done");
  await mark(w, a, "open"); await calendar(w.O, a, day(27));
  same(await days(w), ["27:900"], "the new item put back as well, and done");
  const b = await save(w.O, w, id, day(29), "one");
  await calendar(w.O, b, day(29)); await mark(w, b, "cancelled"); await calendar(w.O, id, day(29), "reopen"); await calendar(w.O, id, day(29));
  same(await days(w), ["27:900", "29:900"], "billed before it was taken off");
  const c = await save(w.O, w, id, day(30), "one");
  await calendar(w.O, c, day(30)); await mark(w, c, "cancelled"); await calendar(w.O, await save(w.O, w, id, day(30), "one"), day(30));
  same(await days(w), ["27:900", "29:900", "30:900"], "changed on its own a second time");
});

for (const how of ["from", "all", "in Barn"])
  await check(`a day that was changed on its own doesn't come back when the chore gets another time (${how})`, async () => {
    const w = await ranch(), id = await evening(w, "2026-12-26", "17:00"), old = await local("2026-12-28", "17:00"), from = how === "from" ? "2026-12-27" : "2026-12-26";
    await calendar(w.O, await save(w.O, w, id, old, "one", { starts_at: old, tz: TZ }), old);
    const was = await local(from, "17:00"), to = await local(from, "19:00");
    if (how === "in Barn") await call(w.O, "update horsegpt.calendar_events set starts_at = $2 where id = $1", [id, to]);
    const n = how === "in Barn" ? id : await save(w.O, w, id, was, how, { starts_at: to, tz: TZ });
    const again = await local("2026-12-28", "19:00"), next = await local("2026-12-29", "19:00");
    await refused(w.O, ACT, [n, again, "done", null], HG);
    await calendar(w.O, n, next);
    same(await dates(w), ["2026-12-28", "2026-12-29"], "bills");
  });
await finish();
