// Season goals, seasons side by side, short facts, town bests, odd typed runs, fix notes, follow news and the fee column (made-up names).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readRules } from "../../lib/best-results.ts";
const D = "../../src/features/results-standings/domain";
const { GOAL_KIND, doneOf, readGoalKind, shareOf } = await import(`${D}/goals.ts`);
const { seasonRows } = await import(`${D}/season-rows.ts`);
const { seasonRecap } = await import(`${D}/season.ts`);
const { factsOf, townOf } = await import(`${D}/facts.ts`);
const { townBests } = await import(`${D}/town-bests.ts`);
const { oddOf } = await import(`${D}/odd-run.ts`);
const { fixNote } = await import(`${D}/fix-note.ts`);
const { briefOf, newsFor, readTell } = await import(`${D}/news.ts`);
const { linesCsv } = await import(`${D}/lines-csv.ts`);

let shows = 0;
const line = (more = {}) => ({ event_date: "2025-03-01", event_name: "Sample Show", event_src: "barrel", event_ref: String(++shows), city: "Sampleton", state: "TX",
  class_name: "Open", discipline: "Barrel racing", go_round: null, place: "4", time_sec: 16, score: null, money: null, horse: "Sample Horse", rider: "Sample Rider",
  source_label: "Sample source", source_url: null, ...more });
const RULES = readRules({ fastest: "Barrel racing (14 to 30); Poles", highest: "Bull riding (1 to 100)", lowest: "", skip: "" });

test("a money goal counts whole dollars, so $999.99 isn't $1,000", () => {
  const s = { runs: 7, shows: 3, paid: 2, won: 1, money: 999.99 };
  assert.deepEqual(Object.keys(GOAL_KIND).map((k) => doneOf(k, s)), [7, 3, 2, 1, 999]);
  assert.ok(shareOf(doneOf("money", s), 1000) < 100);
});

test("winnings that add up to exactly $1,000 meet a $1,000 goal", () => {
  const recap = seasonRecap([10.05, 532.05, 457.9].map((money) => line({ money })));
  assert.equal(doneOf("money", recap), 1000);
});

test("a goal is never at 100% before it is met, and never past it or under nothing", () => {
  assert.deepEqual([shareOf(999, 1000), shareOf(99999999, 100000000), shareOf(1000, 1000), shareOf(30, 10), shareOf(-5, 10), shareOf(0, 10)], [99, 99, 100, 100, 0, 0]);
});

test("the percent shown is the true whole percent", () => {
  assert.deepEqual([shareOf(29, 100), shareOf(57, 100)], [29, 57]);
});

test("only a goal the app knows is read", () => {
  assert.deepEqual(["money", "toString", "Runs", ""].map(readGoalKind), ["money", null, null, null]);
});

const fee = (event_date, entry_fee_cents) => ({ event_date, entry_fee_cents });

test("seasons come newest first, and a year with only fees is still listed", () => {
  const rows = seasonRows([line({ event_date: "2023-05-01", money: 40, place: "1" }), line({ event_date: "2025-05-01" }), line({ event_date: null })],
    [fee("2024-02-01", 5000), fee("2024-03-01", 2500), fee("2025-05-01", null), fee(null, 100)], "calendar", 10);
  assert.deepEqual(rows.map((r) => [r.year, r.runs, r.won, r.paid, r.money, r.shows, r.fees, r.spentCents]),
    [[2025, 1, 0, 0, 0, 1, 0, 0], [2024, 0, 0, 0, 0, 0, 2, 7500], [2023, 1, 1, 1, 40, 1, 0, 0]]);
});

test("a rodeo season that starts in October is named for the year it ends in", () => {
  const lines = [line({ event_date: "2024-09-30" }), line({ event_date: "2024-10-01" })];
  const marks = [fee("2024-10-01", 3000)];
  assert.deepEqual(seasonRows(lines, marks, "rodeo", 10).map((r) => [r.year, r.runs, r.spentCents]), [[2025, 1, 3000], [2024, 1, 0]]);
  assert.deepEqual(seasonRows(lines, marks, "calendar", 10).map((r) => [r.year, r.runs, r.spentCents]), [[2024, 2, 3000]]);
});

/** Newest first: a 1 is a run with a check, a 0 one without. */
const form = (marks, more = {}) => [...marks].map((m, i) => line({ event_date: `2025-03-${String(28 - i).padStart(2, "0")}`, money: m === "1" ? 50 : null, ...more }));

test("facts need enough runs, and a source that never lists an unpaid run is left out", () => {
  assert.equal(factsOf(form("110"), 4, 10), null);
  const paidOnly = form("11111", { source_label: "Checks only" });
  assert.equal(factsOf(paidOnly, 3, 10), null);
  assert.deepEqual(factsOf([...paidOnly, ...form("0101")], 3, 10).lately, { paid: 2, runs: 4 });
});

test("scratches, practice, totals and undated lines are not runs", () => {
  const extra = [line({ place: "Out" }), line({ place: "Exhibition" }), line({ go_round: "Average" }), line({ event_date: null })];
  assert.equal(factsOf([...form("10"), ...extra], 3, 10), null);
});

test("the streak stops at the first run without a check, and one check is not a streak", () => {
  assert.equal(factsOf(form("11011"), 3, 10).inARow, 2);
  assert.equal(factsOf(form("10111"), 3, 10).inARow, 0);
  assert.equal(factsOf(form("01111"), 3, 10).inARow, 0);
  assert.deepEqual(factsOf(form("11011"), 3, 2).lately, { paid: 2, runs: 2 });
});

test("the best town needs the least runs there, and a check", () => {
  const lines = [...form("1100", { city: "Sampleton" }), ...form("11", { city: "Tinyville" }), ...form("000", { city: "Drytown" })];
  assert.deepEqual(factsOf(lines, 3, 20).town, { name: "Sampleton, TX", paid: 2, runs: 4 });
  assert.equal(factsOf(form("000"), 3, 10).town, null);
  assert.deepEqual([townOf({ city: "Sampleton", state: null }), townOf({ city: null, state: "TX" })], ["Sampleton", null]);
});

test("a total or average is never a town's best, and the busiest towns come first", () => {
  const at = (city, time_sec, more) => line({ city, time_sec, ...more });
  const lines = [at("Sampleton", 16), at("Sampleton", 15.5), at("Sampleton", 14.2, { go_round: "Average" }), at("Sampleton", 14.1, { class_name: "Open AVG." }),
    at("Tinyville", 17), at("Totalton", 15, { go_round: "Average" }), at(null, 14.5), at("Bulltown", null, { discipline: "Bull riding", score: 80 })];
  assert.deepEqual(townBests(lines, RULES, 5), [{ town: "Sampleton, TX", sport: "Barrel racing", time: 15.5, results: 2 }, { town: "Tinyville, TX", sport: "Barrel racing", time: 17, results: 1 }]);
  assert.deepEqual(townBests(lines, RULES, 1).map((b) => b.town), ["Sampleton, TX"]);
});

const typed = (id, more) => ({ id, owner_id: "me", horse_name: "Sample Horse", class_name: "Open", discipline: "Barrel racing", run_on: "2025-03-01", time_text: "15.500", time_seconds: 15.5, score: null, ...more });
const odd = (run, others = []) => oddOf(run, [run, ...others], RULES);

test("a time or score one run in the sport can't have is pointed out", () => {
  assert.deepEqual([odd(typed("a", { time_seconds: 1.5 })), odd(typed("a", { time_seconds: 31 })), odd(typed("a", { time_seconds: 14 }))], [["range"], ["range"], []]);
  assert.deepEqual(odd(typed("a", { discipline: " bull riding ", score: 243, time_seconds: null })), ["range"]);
  assert.deepEqual(odd(typed("a", { discipline: "Ranch sorting", time_seconds: 900 })), []);
  assert.deepEqual(odd(typed("a", { time_seconds: null, time_text: null })), []);
});

test("the same run twice is flagged, but not another owner's or one without a time", () => {
  const run = typed("a");
  assert.deepEqual(odd(run, [typed("b", { horse_name: " sample horse ", class_name: "OPEN" })]), ["twice"]);
  assert.deepEqual(odd(run, [typed("b", { owner_id: "someone else" })]), []);
  assert.deepEqual(odd(run, [typed("b", { run_on: "2025-03-02" })]), []);
  assert.deepEqual(odd(typed("a", { time_text: null }), [typed("b", { time_text: null })]), []);
  assert.deepEqual(odd(typed("a", { time_seconds: 1.5 }), [typed("b")]), ["range", "twice"]);
});

test("a fix note shows on its own site and subdomains only", () => {
  const set = " NRHA.com = Email the office. | other.org = Call them.";
  const got = (url) => fixNote(set, url);
  assert.deepEqual(["https://nrha.com/r/1", "https://www.nrha.com/r", "https://results.nrha.com/r", "https://other.org"].map(got), ["Email the office.", "Email the office.", "Email the office.", "Call them."]);
  assert.deepEqual(["https://notnrha.com/r", "https://nrha.com.example.net", "not a url", "", null].map(got), [null, null, null, null, null]);
  assert.deepEqual([fixNote("", "https://nrha.com"), fixNote("nrha.com = ", "https://nrha.com"), fixNote("just words", "https://nrha.com")], [null, null, null]);
});

const news = (on, more = {}) => ({ key: `${on}${more.words}`, words: "news", href: "/x", on, ...more });

test("a follow can ask for checks or wins, and news without either always counts", () => {
  const all = [news("2025-03-01", { words: "show" }), news("2025-03-01", { words: "none", paid: false, won: false }), news("2025-03-01", { words: "check", paid: true, won: false }), news("2025-03-01", { words: "win", paid: false, won: true })];
  const got = (tell) => newsFor(all, tell).map((n) => n.words);
  assert.deepEqual([got("all"), got("paid"), got("won")], [["show", "none", "check", "win"], ["show", "check"], ["show", "win"]]);
  assert.deepEqual(["won", "constructor", ""].map(readTell), ["won", null, null]);
});

test("the summary is newest first, without quiet follows, old news or what is still to come", () => {
  const all = [
    { name: "Bea Sample", quiet: false, news: [news("2025-03-05T18:00:00Z"), news("2025-02-27"), news("2025-03-11"), news(null)] },
    { name: "Ada Sample", quiet: false, news: [news("2025-03-05"), news("2025-03-10"), news("2025-03-01")] },
    { name: "Hidden Sample", quiet: true, news: [news("2025-03-09")] },
  ];
  const got = (most) => briefOf(all, "2025-03-01", "2025-03-10", most).map((l) => [l.name, l.on]);
  assert.deepEqual(got(10), [["Ada Sample", "2025-03-10"], ["Ada Sample", "2025-03-05"], ["Bea Sample", "2025-03-05"], ["Ada Sample", "2025-03-01"]]);
  assert.equal(got(2).length, 2);
});

test("the spreadsheet has a fee column only when fees are asked for", () => {
  const lines = [line({ money: 50 }), line()];
  const [head, first] = linesCsv(lines).split("\r\n");
  assert.ok(!head.includes("My entry fee") && first.endsWith("Sample source,"));
  const withFees = linesCsv(lines, (l) => (l.money ? 35.5 : null)).split("\r\n");
  assert.deepEqual(withFees.slice(0, 3).map((r) => r.split(",").at(-1)), ["My entry fee", "35.5", ""]);
  assert.ok(withFees.slice(0, 3).every((r) => r.split(",").length === head.split(",").length + 1));
});
