// Race picks, the server's own files run with a made-up database: what a save writes, what a member is told, and what happens when something doesn't load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { client, form, step, world } from "./fixtures/server-code.mjs";

const code = (p) => import(`../../src/features/racing-fan/${p}.ts`);
const CARD = "11111111-1111-4111-8111-111111111111", HORSE = "22222222-2222-4222-8222-222222222222", ME = "33333333-3333-4333-8333-333333333333";
const DOWN = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
world.userId = ME;
const { changeRace } = await code("actions/change-race"), { takeBackPick } = await code("actions/take-back-pick"), { removeRunner } = await code("actions/remove-runner"), { savePick } = await code("actions/save-pick");
const me = await code("data/me"), races = await code("data/races"), { allMyPicks } = await code("data/all-my-picks");
const { saveResults } = await code("actions/save-results"), { myPicksCsv } = await code("services/my-picks-csv");

/** Saves the post time and links form of a race that runs at 10 PM Pacific on Jan 10, from a phone in `tz`. Answers what was written. */
async function savedFrom(tz, fields) {
  const race = { id: CARD, track: "Sample Downs", race_date: "2027-01-10", race_no: 1, status: "open", source: "typed", starts_at: "2027-01-11T06:00:00+00:00", tz: "America/Los_Angeles", created_by: ME };
  let wrote = null;
  world.tz = tz;
  world.db = client((q) => { const u = step(q, "update"); if (u) { wrote = u[0]; return { data: [{ id: CARD }], error: null }; } return { data: [race], error: null }; });
  const said = await changeRace(null, form({ card: CARD, stream: "https://example.com/live", replay: "", ...fields }));
  assert.deepEqual(said, { ok: true, message: "Saved." });
  return wrote;
}
test("a post time belongs to the race's own day and time zone, wherever the member saves it from", async () => {
  for (const tz of ["America/New_York", "America/Los_Angeles", "Asia/Tokyo"]) {
    assert.equal(new Date((await savedFrom(tz, { time: "21:30" })).starts_at).toISOString(), "2027-01-11T05:30:00.000Z", `9:30 PM there, from ${tz}`);
    assert.ok(!("starts_at" in (await savedFrom(tz, { time: "22:00" }))), `a video link alone never touches the time, from ${tz}`);
  }
  assert.equal((await savedFrom("America/New_York", { time: "" })).starts_at, null, "an emptied box takes the time off");
  assert.ok(!("starts_at" in (await savedFrom("America/New_York", {}))), "no box, no change");
});

test("taking back a pick or taking out a horse says so only when something was removed", async () => {
  const says = async (action, fields, rows) => {
    world.db = client((q) => ({ data: step(q, "select") ? rows : null, error: null }));
    return action(null, form(fields));
  };
  assert.deepEqual(await says(takeBackPick, { card: CARD }, [{ id: "p" }]), { ok: true, message: "Your pick is taken back." });
  assert.equal((await says(takeBackPick, { card: CARD }, [])).ok, false);
  assert.deepEqual(await says(removeRunner, { card: CARD, entry: HORSE }, [{ id: HORSE }]), { ok: true, message: "Taken out." });
  assert.equal((await says(removeRunner, { card: CARD, entry: HORSE }, [])).ok, false);
});

test("settings that didn't load are never passed off as the starting ones, and results stay covered meanwhile", async () => {
  world.db = client(() => DOWN);
  const lost = await me.mySettings();
  assert.deepEqual([lost.state, lost.hide_results], ["error", true]);
  world.db = client(() => ({ data: [], error: null }));
  assert.deepEqual(await me.mySettings(), { ...me.PLAYER_START, state: "ok" }, "nothing saved yet");
  world.db = client(() => ({ data: [{ ...me.PLAYER_START, shows: "only_me" }], error: null }));
  assert.equal((await me.mySettings()).shows, "only_me");
});

test("a best pick that didn't load is unknown, not off, and a save without the box leaves it alone", async () => {
  world.db = client(() => DOWN);
  assert.equal(await races.myBest(CARD), null);
  let wrote;
  world.db = client((q) => { wrote = step(q, "upsert")[0]; return { data: null, error: null }; });
  await savePick(null, form({ card: CARD, win: HORSE }));
  assert.ok(!("best" in wrote), "box not on the form");
  await savePick(null, form({ card: CARD, win: HORSE, best_shown: "1" }));
  assert.equal(wrote.best, false, "box on the form, not ticked");
  await savePick(null, form({ card: CARD, win: HORSE, best_shown: "1", best: "1" }));
  assert.equal(wrote.best, true, "ticked");
});

test("a pick saved after the race closed says the race is closed", async () => {
  world.db = client(() => ({ data: null, error: { code: "42501", message: 'new row violates row-level security policy for table "race_picks"' } }));
  assert.deepEqual(await savePick(null, form({ card: CARD, win: HORSE })), { ok: false, message: "This race is closed, or it isn't yours to change." });
});

test("long lists are read to the end, in one fixed order, and half a list is never passed off as the whole", async () => {
  const MOST = 1000, all = Array.from({ length: 2300 }, (_, i) => ({ card_id: String(i).padStart(5, "0"), race_cards: { race_date: "2026-06-01" } }));
  const answer = (stopAt) => client((q) => {
    assert.ok(step(q, "order"), "a page needs a fixed order");
    const [from, to] = step(q, "range") ?? [0, (step(q, "limit") ?? [Infinity])[0] - 1];
    if (from >= stopAt) return DOWN;
    return { data: all.slice(from, Math.min(to + 1, from + MOST)), error: null };
  });
  for (const read of [allMyPicks, me.myScores, me.myPickDays]) {
    world.db = answer(Infinity);
    const r = await read();
    assert.deepEqual([r.state, r.rows.length, new Set(r.rows.map((x) => x.card_id)).size], ["ok", 2300, 2300]);
    world.db = answer(1000);
    assert.deepEqual(await read(), { state: "error", rows: [] });
  }
});

/** A made-up race list, cut and sorted the way the database does it. */
const calendar = (days) => client((q) => {
  const all = (name) => q.filter((x) => x[0] === name).map((x) => x.slice(1));
  let rows = days.map((d, i) => ({ id: String(i), race_date: d, starts_at: null, track: "Sample Downs", race_no: 1 }));
  for (const [, v] of all("gte")) rows = rows.filter((r) => r.race_date >= v);
  for (const [, v] of all("lte")) rows = rows.filter((r) => r.race_date <= v);
  for (const [, v] of all("lt")) rows = rows.filter((r) => r.race_date < v);
  const up = all("order").find(([k]) => k === "race_date")[1].ascending;
  rows.sort((a, b) => (up ? 1 : -1) * a.race_date.localeCompare(b.race_date));
  return { data: rows.slice(0, step(q, "limit")[0]), error: null };
});
const dayAt = (n) => new Date(Date.UTC(2027, 0, 10) + n * 86_400_000).toISOString().slice(0, 10);

test("a full calendar never pushes out the nearest races, ahead or gone by", async () => {
  world.db = calendar(Array.from({ length: 900 }, (_, i) => dayAt(i - 300)));
  const r = await races.listRaces({ from: dayAt(-300), today: dayAt(0) });
  assert.equal(r.state, "ok");
  const got = r.rows.map((x) => x.race_date);
  assert.deepEqual(got.slice(0, 3), [dayAt(0), dayAt(1), dayAt(2)], "today and ahead, soonest first");
  assert.deepEqual(got.filter((d) => d < dayAt(0)).slice(0, 3), [dayAt(-1), dayAt(-2), dayAt(-3)], "gone by, newest first");
  assert.equal(new Set(r.rows.map((x) => x.id)).size, got.length, "no race twice");
  assert.deepEqual((await races.listRaces({ from: dayAt(5), to: dayAt(6), today: dayAt(0) })).rows.map((x) => x.race_date), [dayAt(5), dayAt(6)]);
  assert.deepEqual((await races.listRaces({ from: dayAt(-6), to: dayAt(-5), today: dayAt(0) })).rows.map((x) => x.race_date), [dayAt(-5), dayAt(-6)]);
  world.db = client((q) => (step(q, "lt") ? DOWN : { data: [], error: null }));
  assert.deepEqual(await races.listRaces({ from: dayAt(-6), today: dayAt(0) }), { rows: [], state: "error" }, "half a list is not the list");
});

test("horse names that don't load stop the download; a horse taken off the list is named as that", async () => {
  const pick = { card_id: CARD, win_entry: HORSE, place_entry: null, show_entry: null, exacta_first: null, exacta_second: null, race_cards: { race_date: "2026-06-01" } };
  const answer = (names) => client((q) => {
    const from = step(q, "from")?.[0];
    if (from === "race_entries") return names;
    if ((step(q, "range") ?? [0])[0] > 0) return { data: [], error: null };
    if (from === "race_picks") return { data: [pick], error: null };
    return { data: from === "race_cards" ? [{ id: CARD, track: "Sample Downs", race_no: 4, race_date: "2026-06-01", source: "typed" }] : [], error: null };
  });
  world.db = answer({ data: [{ id: HORSE, horse_name: "Sample Dancer" }], error: null });
  assert.match(await myPicksCsv(), /Sample Dancer/);
  world.db = answer({ data: [], error: null });
  assert.match(await myPicksCsv(), /A horse no longer listed/);
  world.db = answer(DOWN);
  assert.equal(await myPicksCsv(), null);
});

test("a race that didn't load is never called gone, and never asked for its winner", async () => {
  world.db = client(() => DOWN);
  const again = { ok: false, message: "This race didn't load. Try again." };
  assert.deepEqual(await changeRace(null, form({ card: CARD, time: "" })), again);
  assert.deepEqual(await saveResults(null, form({ card: CARD, [`pos-${HORSE}`]: "1" })), again);
  world.db = client(() => ({ data: [], error: null }));
  assert.equal((await changeRace(null, form({ card: CARD, time: "" }))).message, "That race isn't there any more.");
});
