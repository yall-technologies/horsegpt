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
