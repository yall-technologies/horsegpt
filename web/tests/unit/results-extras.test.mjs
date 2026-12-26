// Standings gaps, freshness, a chance of a check, badges and the question of the day (made-up names).
import { test } from "node:test";
import assert from "node:assert/strict";
const D = "../../src/features/results-standings/domain";
const { gapTo, hasFinals, movedSince, ranksOf } = await import(`${D}/standing-depth.ts`);
const { freshness } = await import(`${D}/freshness.ts`);
const { chanceAt, myTimes, overall } = await import(`${D}/chance.ts`);
const { earned, readBadges } = await import(`${D}/badges.ts`);
const { questionFrom, streakOf } = await import(`${D}/daily-question.ts`);

const board = [1, 2, 3, 4].map((rank) => ({ rank, ref: `r${rank}`, money: 100 - rank * 10 }));
test("the last one in is measured from the first one out, and the other way round", () => {
  assert.deepEqual(gapTo(board, board[1], 2), { side: "in", money: 10, against: 3 });
  assert.deepEqual(gapTo(board, board[3], 2), { side: "out", money: 20, against: 2 });
  assert.equal(gapTo(board, board[1], 9), null, "a board shorter than the finals has nobody out");
  assert.equal(gapTo(board, { ...board[1], money: null }, 2), null);
  assert.deepEqual([hasFinals("prca_gb"), hasFinals("wpra_barrels"), hasFinals("barrel_horses")], [true, true, false]);
});

test("moves compare with the earlier day, and a new name has none", () => {
  const before = ranksOf([{ rank: 5, ref: "r1", money: 1 }, { rank: 1, ref: "r2", money: 2 }]);
  assert.deepEqual(board.slice(0, 3).map((r) => movedSince(before, r)), [4, -1, null]);
  assert.equal(movedSince(null, board[0]), null);
});

test("a source goes quiet after the Admin number of days, and never without that number", () => {
  const now = Date.parse("2024-06-20T12:00:00Z");
  const all = [{ src: "wpra", latest: "2024-06-10", events: 1 }, { src: "prca", latest: "2024-06-01", events: 1 }, { src: "new", latest: null, events: 0 }];
  assert.deepEqual(freshness(all, 14, now).map((s) => [s.name, s.daysOld, s.quiet]), [["WPRA rodeos", 10, false], ["PRCA rodeos", 19, true], ["new", null, true]]);
  assert.ok(freshness(all, null, now).every((s) => !s.quiet));
});

const paid = (division, time_sec, money, place = "1") => ({ class_name: "Open", division, go_round: null, place, time_sec, score: null, money, horse: null, rider: "R" });
test("a time gets a check only inside a division's paid times, or ahead of them all", () => {
  const show = [paid("1D", 15, 100), paid("1D", 15.2, 50, "2"), paid("1D", 15.4, null, "3"), paid("2D", 15.5, 80), paid("2D", 15.7, 40, "2"), { ...paid("1D", 14, 500), class_name: "Youth" }];
  const c = chanceAt(show, [14.8, 15.1, 15.3, 15.6, 15.9]);
  assert.deepEqual([c.class_name, c.hits, c.of], ["Open", 3, 5]);
  assert.equal(overall([c, { ...c, hits: 0 }]), 0.3);
  assert.deepEqual([chanceAt([paid("1D", 15, null)], [15]), overall([])], [null, null]);
});

test("my times are the newest runs that counted, one per run", () => {
  const l = (event_ref, event_date, time_sec, more) => ({ event_ref, event_date, time_sec, place: "4", discipline: "Barrel racing", rider: "R", horse: "H", class_name: "Open", ...more });
  assert.deepEqual(myTimes([l("1", "2024-01-01", 16), l("2", "2024-02-01", 15.5), l("2", "2024-02-01", 15.5, { class_name: "Youth" }), l("3", "2024-03-01", 14, { place: "No time" }), l("4", "2024-04-01", 20, { discipline: "Poles" })], "Barrel racing", 5), [15.5, 16]);
});

test("badges read the Admin list, skip a bad line, and show the highest of each kind", () => {
  const rules = readBadges("First win: wins 1; Ten wins: wins 10; $1,000 won: money 1000; nonsense; Big: horses 3");
  assert.equal(rules.length, 3);
  assert.deepEqual(earned(rules, { runs: 40, won: 12, paid: 20, money: 999 }).map((b) => b.name), ["Ten wins"]);
});

test("the question is the same for everybody that day, holds the right time, and moves its spot between days", () => {
  const show = { name: "Sample Show", src: "barrel", ref: "1" };
  const q = questionFrom("2026-01-01", show, [paid(null, 15.123, 100)]);
  assert.deepEqual(q, questionFrom("2026-01-01", show, [paid(null, 15.123, 100)]));
  assert.equal(q.question.choices[q.answer], 15.123);
  assert.equal(new Set(q.question.choices).size, 4);
  const spots = new Set(Array.from({ length: 28 }, (_, i) => questionFrom(`2026-02-${String(i + 1).padStart(2, "0")}`, show, [paid(null, 15.123, 100)]).answer));
  assert.equal(spots.size, 4);
  assert.equal(questionFrom("2026-01-01", show, []), null);
});

test("a streak breaks on a wrong answer or a missed day, not on today still open", () => {
  const g = (asked_on, was_right = true) => ({ asked_on, was_right });
  assert.equal(streakOf([g("2026-01-01"), g("2026-01-02"), g("2026-01-03")], "2026-01-03"), 3);
  assert.equal(streakOf([g("2026-01-01"), g("2026-01-03")], "2026-01-03"), 1);
  assert.equal(streakOf([g("2026-01-02"), g("2026-01-03", false)], "2026-01-02"), 0);
  assert.equal(streakOf([g("2026-01-01")], "2026-01-03"), 0);
});

test("leaders: equal amounts share a place, and the Admin list of words that are no name is read plainly", async () => {
  const { placesOf, readPick, skipWords } = await import("../../src/features/results-standings/domain/leaders.ts");
  assert.deepEqual(placesOf([9, 7, 7, 3]), [1, 2, 2, 4]);
  assert.deepEqual(skipWords(" Non Member; horse ;; TBA"), ["non member", "horse", "tba"]);
  assert.deepEqual(readPick({ who: "horse", by: "toString" }), { kind: "horse", by: "money", years: "1" });
  assert.deepEqual(readPick({ who: "sire", by: "runs", years: "all" }), { kind: "sire", by: "runs", years: "all" });
});

test("a challenge counts a run once whatever its classes, only between its days, and leaves scratches out", async () => {
  const { scoreOf, phaseOf } = await import(`${D}/challenge.ts`);
  const line = (o) => ({ event_date: "2026-01-10", event_ref: "1", event_src: "barrel", event_name: "Show", class_name: "Open", rider: "Ann", horse: "Dash", time_sec: 15.5, place: "2", money: 0, ...o });
  const p = { points_run: 1, points_check: 3, points_win: 5 };
  const lines = [line({ place: "1", money: 100 }), line({ class_name: "Youth", money: 50 }), line({ time_sec: 16 }), line({ time_sec: null, place: "Out" }), line({ event_date: "2026-02-01", time_sec: 15.1, place: "1" })];
  assert.deepEqual(scoreOf(lines, "2026-01-01", "2026-01-31", p), { runs: 2, checks: 1, wins: 1, points: 10 });
  assert.deepEqual(["2025-12-31", "2026-01-01", "2026-01-31", "2026-02-01"].map((d) => phaseOf({ starts_on: "2026-01-01", ends_on: "2026-01-31" }, d)), ["soon", "on", "on", "over"]);
});

test("a follow is only read when its kind and source go together, and opens its own page", async () => {
  const { followHref, readTarget } = await import(`${D}/follow.ts`);
  assert.equal(readTarget("horse", "any", "x"), null);
  assert.equal(readTarget("sire", "barrel", "x"), null);
  assert.equal(readTarget("toString", "any", "x"), null);
  assert.equal(followHref(readTarget("venue", "any", "Sample Arena")), "/results/events/venue/Sample%20Arena");
  assert.equal(followHref(readTarget("sire", "any", "a b")), "/sires/a%20b");
  assert.equal(followHref(readTarget("board", "any", "prca_gb")), "/standings?board=prca_gb");
  assert.equal(followHref(readTarget("event", "barrel", "9")), "/results/event/barrel/9");
});

test("a run without one of my horses can't be shared with a team, and only a run at a show here can be sent to the show", async () => {
  const { canAsk, readSeen, seenChoices } = await import(`${D}/added.ts`);
  assert.deepEqual(seenChoices(false), ["private", "members"]);
  assert.equal(readSeen("everyone"), null);
  assert.deepEqual([["e", "unverified"], ["e", "pending"], [null, "unverified"], ["e", "rejected"]].map(([event_id, verification]) => canAsk({ event_id, verification })), [true, false, false, true]);
});

test("somebody who joined after a challenge was under way is marked late, and a back-dated start marks nobody on its first day", async () => {
  const { joinedLate } = await import(`${D}/challenge.ts`);
  const c = { starts_on: "2026-01-10", created_at: "2026-01-05T10:00:00Z" };
  assert.deepEqual(["2026-01-06", "2026-01-10", "2026-01-11"].map((d) => joinedLate(c, `${d}T12:00:00Z`)), [false, false, true]);
  assert.equal(joinedLate({ ...c, starts_on: "2025-01-01" }, "2026-01-05T12:00:00Z"), false);
});

test("an average is never one run: not a fastest time, not a paid time, not a recent run, not the question", async () => {
  const { fastestOf } = await import(`${D}/place-best.ts`);
  const { lastRuns } = await import(`${D}/form.ts`);
  const { roundsOf } = await import(`${D}/event-depth.ts`);
  const of = (go_round, time_sec, o = {}) => ({ event_date: "2026-01-10", event_ref: "1", event_src: "barrel", discipline: "Barrel racing", class_name: "Open", division: null, go_round, place: "1", time_sec, score: null, money: 100, horse: "SAMPLE MOUNT", rider: "Sample Rider", ...o });
  const lines = [of("Average", 15.2), of("1st Go", 15.4), of("2nd Go", 15.3), of(null, 14.9, { class_name: "Open AVG." }), of(null, 30.1, { class_name: "Futurity Aggregate Results" })];
  assert.deepEqual(fastestOf([{ show: "a", lines }], 5).map((r) => r.line.time_sec), [15.3, 15.4]);
  assert.deepEqual(myTimes(lines, "Barrel racing", 5).sort(), [15.3, 15.4]);
  assert.equal(chanceAt([of("Average", 30)], [16]), null);
  assert.equal(lastRuns(lines, 5).length, 2);
  assert.match(questionFrom("2026-01-01", { name: "Show", src: "barrel", ref: "1" }, lines).question.class_name, /^Open · (1st|2nd) Go$/);
  const [t] = roundsOf(lines); // the rounds of a rodeo are named, not numbered
  assert.deepEqual([t.rounds, t.rows.map((r) => r.total)], [["1", "2"], [15.4 + 15.3]]);
});
