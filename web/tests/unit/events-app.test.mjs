// Events and Entries: the plain rules behind the finder, the entry cart, paying in parts, the calendar file and outside listings.
import assert from "node:assert/strict";
import test from "node:test";
import { eventsIcs, googleLink } from "../../src/features/events-entries/domain/calendar-links.ts";
import { clashes, monthWeeks, plusDays, weekendSpan } from "../../src/features/events-entries/domain/days.ts";
import { metersApart } from "../../src/features/events-entries/domain/distance.ts";
import { ageWords, canPick, cartTotal, lineNotes, readLines, sameAsLast } from "../../src/features/events-entries/domain/entry-lines.ts";
import { readClassRules, readEventRules } from "../../src/features/events-entries/domain/entry-rules.ts";
import { eventPayment, payChoices } from "../../src/features/events-entries/domain/event-payment.ts";
import { filterWords, finderHref, isNarrowed, readFilters } from "../../src/features/events-entries/domain/filters.ts";
import { hoursDone } from "../../src/features/events-entries/domain/hours.ts";
import { addedCents, fromWpra, readFacts } from "../../src/features/events-entries/domain/listing.ts";
import { eventProblem } from "../../src/features/events-entries/domain/problems.ts";
import { myDraws, nowRunning } from "../../src/features/events-entries/domain/riders-ahead.ts";
import { byShow, runsCsv, seasons, splitShows } from "../../src/features/events-entries/domain/season.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const LISTS = { disciplines: ["Barrel racing", "Poles"], kinds: ["show", "rodeo"] };

test("days: weekends, whole weeks and month ends", () => {
  assert.equal(plusDays("2026-12-31", 1), "2027-01-01");
  assert.deepEqual(weekendSpan("2026-12-23"), { from: "2026-12-25", to: "2026-12-27" });
  assert.deepEqual(weekendSpan("2026-12-26"), { from: "2026-12-26", to: "2026-12-27" });
  assert.deepEqual(weekendSpan("2026-12-27"), { from: "2026-12-27", to: "2026-12-27" });
  const weeks = monthWeeks("2027-02");
  assert.equal(weeks[0][0], "2027-01-31");
  assert.ok(weeks.every((w) => w.length === 7) && weeks.at(-1).includes("2027-02-28"));
});
test("days: two shows on one day are a clash, back to back shows aren't", () => {
  const e = (id, starts_on, ends_on = null) => ({ id, starts_on, ends_on });
  assert.equal(clashes([e("a", "2027-01-08", "2027-01-10"), e("b", "2027-01-10")]).length, 1);
  assert.equal(clashes([e("a", "2027-01-08", "2027-01-09"), e("b", "2027-01-10")]).length, 0);
});
test("filters: a search survives the trip to an address and back, and odd values are dropped", () => {
  const f = readFilters({ q: " spring ", state: "tx,zz,OK", kind: "rodeo,nope", sport: "barrel racing", lat: "32.7", lng: "-97.3", r: "100", open: "1", added: "1000", sort: "near" }, LISTS);
  assert.deepEqual(f, { q: "spring", states: ["TX", "OK"], kinds: ["rodeo"], disciplines: ["Barrel racing"], lat: 32.7, lng: -97.3, miles: 100, added: 1000, open: true, sort: "near" });
  assert.deepEqual(readFilters(Object.fromEntries(new URL(finderHref(f), "https://x.test").searchParams), LISTS), f);
  assert.deepEqual(readFilters({ lat: "999", lng: "1", from: "soon", added: "7", sort: "near" }, LISTS), {});
  assert.equal(isNarrowed({ sort: "date" }), false);
  assert.match(filterWords(f, (k) => k), /Barrel racing · rodeo · TX, OK · within 100 miles/);
  assert.equal(filterWords({}, (k) => k), "Every new event");
});
test("calendar file: all-day event, closing reminder, commas kept, no line over 75 letters", () => {
  const e = { id: ID, name: "Winter, Finals; round 2", starts_on: "2027-01-08", ends_on: "2027-01-10", place: "Sample Arena, 1 Long Road ".repeat(5), url: "https://x.test/events/a", closes_at: "2027-01-02T23:00:00Z" };
  const ics = eventsIcs([e], new Date("2026-12-26T00:00:00Z"));
  assert.match(ics, /DTSTART;VALUE=DATE:20270108\r\nDTEND;VALUE=DATE:20270111/);
  assert.match(ics, /SUMMARY:Winter\\, Finals\\; round 2/);
  assert.match(ics, /TRIGGER:-P1D/);
  assert.ok(ics.split("\r\n").every((l) => l.length <= 75));
  assert.match(googleLink(e), /dates=20270108%2F20270111/);
});

const klass = (o = {}) => ({ id: ID, name: "Open 4D", feeCents: 5000, team: false, spotsLeft: null, offered: false, minAge: null, maxAge: null, membership: null, maxPerRider: null, registeredOnly: false, registry: null, minHorseAge: null, maxHorseAge: null, showYear: 2027, ...o });
test("entry cart: full classes can't be picked unless a spot is held", () => {
  assert.equal(canPick(klass({ spotsLeft: 0 })), false);
  assert.equal(canPick(klass({ spotsLeft: 0, offered: true })), true);
  assert.equal(ageWords({ minAge: 10, maxAge: 17 }), "Riders 10 to 17");
  assert.deepEqual(lineNotes({ horse: "h" }, klass({ spotsLeft: 1 }), { papers: ["Coggins ran out"] }), ["1 spot left", "Coggins ran out"]);
  assert.equal(cartTotal([{ classId: ID }, { classId: ID }, { classId: "" }], [klass()]), 10000);
});
test("entry cart: same as last time matches by class name once, and leaves out what isn't offered", () => {
  const past = [{ className: "open 4d", horse: "h1", horseName: "Sample", rider: "R", pref: "early" }, { className: "Open 4D", horse: "h1", horseName: "Sample", rider: "R", pref: "early" }, { className: "Poles", horse: "h1", horseName: null, rider: "R", pref: "none" }];
  const lines = sameAsLast(past, [klass()], [{ id: "h1", label: "Sample", papers: [] }], 5);
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].key, lines[0].classId, lines[0].horse, lines[0].pref], [5, ID, "h1", "early"]);
});
test("entry cart: what was posted is read safely", () => {
  assert.ok("problem" in readLines("{oops"));
  assert.ok("problem" in readLines("[]"));
  assert.ok("problem" in readLines(JSON.stringify([{ classId: ID }])));
  const { lines } = readLines(JSON.stringify([{ classId: ID, horse: ID, horseName: "x", rider: " Sample Rider ", pref: "fast", role: "judge" }]));
  assert.deepEqual(lines[0], { class_id: ID, animal_id: ID, horse_name: null, rider_name: "Sample Rider", start_pref: "none", team_role: null, notes: null, rider_age: null, horse_reg_number: null });
});
test("show office rules: empty means none, and mistakes are named", () => {
  const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  assert.deepEqual(readClassRules(form({})), { row: { entry_limit: null, min_age: null, max_age: null, needs_membership: null, team_event: false, registered_only: false, registry: null, min_horse_age: null, max_horse_age: null } });
  assert.match(readClassRules(form({ entry_limit: "0" })).error, /1 to 5000/);
  assert.match(readClassRules(form({ min_age: "18", max_age: "10" })).error, /oldest/);
  assert.deepEqual(readEventRules(form({ address: " 1 Road " })), { address: "1 Road", enter_how: null, entry_terms: null, cover: null, ground: null });
});

const paid = { id: "cs_test_abc", payment_status: "paid", amount_total: 5000, currency: "USD", metadata: { kind: "event_entry", event_id: ID, payer_id: ID }, payment_intent: { id: "pi_1" } };
test("card payments: only a paid test session for an event counts", () => {
  assert.deepEqual(eventPayment(paid), { ok: true, pay: { session: "cs_test_abc", event: ID, payer: ID, cents: 5000, currency: "usd", intent: "pi_1" } });
  const why = (o) => eventPayment({ ...paid, ...o }).reason;
  assert.equal(why({ id: "cs_live_abc" }), "live_mode");
  assert.equal(why({ livemode: true }), "live_mode");
  assert.equal(why({ payment_status: "unpaid" }), "not_paid");
  assert.equal(why({ metadata: { kind: "ticket" } }), "not_event");
  assert.equal(why({ amount_total: 0 }), "bad_data");
  assert.equal(eventPayment(null).reason, "not_event");
});
test("paying in parts: parts run out, and the last one is always the rest", () => {
  const c = (total_cents, paid_cents, payments) => payChoices({ total_cents, paid_cents, payments }, 3);
  assert.deepEqual(c(10000, 0, 0), [{ parts: 1, cents: 10000 }, { parts: 2, cents: 5000 }, { parts: 3, cents: 3334 }]);
  assert.deepEqual(c(10000, 3334, 1).map((x) => x.cents), [6666, 3333]);
  assert.deepEqual(c(10000, 6667, 2), [{ parts: 1, cents: 3333 }]);
  assert.deepEqual(c(10000, 10000, 1), []);
  assert.deepEqual(c(60, 0, 0), [{ parts: 1, cents: 60 }]);
});

const run = (o) => ({ id: "r", from: "here", event_id: "e1", event: "Sample Show", slug: "s", starts_on: "2027-01-08", ends_on: "2027-01-09", place: null, tz: null, class_name: "4D", horse: "=HYPER", rider: 'A "B"', status: "entered", fee_cents: 5000, draw: 3, run_at: null, back_number: null, ...o });
test("my entries: one show with entries from two places, totals leave out scratches, the file is safe to open", () => {
  const runs = [run({}), run({ id: "r2", status: "scratched" }), run({ id: "r3", from: "outside", event_id: null, event: "Other", starts_on: "2026-05-01", ends_on: null })];
  assert.equal(byShow(runs).length, 2);
  assert.deepEqual(seasons(runs)[0], { year: "2027", shows: 1, entries: 1, fee_cents: 5000, scratched: 1 });
  const s = splitShows(byShow(runs), "2027-01-09");
  assert.deepEqual([s.now.length, s.ahead.length, s.past.length], [1, 0, 1]);
  const csv = runsCsv(runs, 100);
  assert.match(csv, /"'=HYPER","A ""B""",entered,50\.00/);
});
test("riders ahead: scratches aren't counted and a posted time wins over a guess", () => {
  const draw = [1, 2, 3, 4, 5].map((n) => ({ draw_position: n, entry_status: n === 3 ? "scratched" : "accepted" }));
  const live = [{ classId: "c", draw, board: [{ slot: "up_now", draw_position: 2 }] }];
  const entry = { id: "e", class_id: "c", horse_name: "Sample", status: "accepted", draw_position: 5, ride_at: null };
  const now = new Date("2027-01-08T12:00:00Z");
  assert.equal(nowRunning(live[0], draw), 2);
  const [d] = myDraws({ entries: [entry], live, classes: [{ id: "c", name: "4D", status: "running", starts_at: null }] }, 60, now);
  assert.equal(d.ahead, 2);
  assert.equal(d.guessAt, "2027-01-08T12:02:00.000Z");
  const [p] = myDraws({ entries: [{ ...entry, ride_at: "2027-01-08T15:00:00Z" }], live, classes: [] }, 60, now);
  assert.deepEqual([p.guessAt, p.postedAt], [null, "2027-01-08T15:00:00Z"]);
  const [u] = myDraws({ entries: [entry], live: live.map((l) => ({ ...l, board: [{ slot: "up_now", draw_position: entry.draw_position }] })), classes: [] }, 60, now);
  assert.deepEqual([d.upNow, u.upNow, u.ahead, u.guessAt], [false, true, 0, null]);
});
test("volunteer hours count only shifts that are over", () => {
  const s = (a, b) => ({ starts_at: `2027-01-08T${a}:00Z`, ends_at: `2027-01-08T${b}:00Z` });
  assert.equal(hoursDone([s("08:00", "10:30"), s("11:00", "15:00")], new Date("2027-01-08T12:00:00Z")), 2.5);
});
test("distance is about right, and a refusal turns into words", () => {
  assert.ok(Math.abs(metersApart({ lat: 0, lng: 0 }, { lat: 0, lng: 1 }) - 111195) < 100);
  assert.match(eventProblem("P0001: HG_CLASS_FULL"), /waiting list/);
  assert.equal(eventProblem("something else"), null);
});
test("outside listings: words kept as written, added money summed, nothing guessed", () => {
  const classes = "Open 5D / $85.00 / $4,000.00\nBreakaway / $50.00 / $500.00\nExhibition / $5.00 / none";
  assert.equal(addedCents(classes), 450000);
  assert.equal(addedCents(undefined), 0);
  assert.deepEqual(readFacts([["Stalls", " 20 "], ["x"], null, ["Empty", ""]]), [["Stalls", "20"]]);
  const r = fromWpra({ ref: "9", name: "Sample Race", kind: "Jackpot", start_date: "2027-01-08", end_date: null, venue: "Sample Arena", address: null, city: "Sample", state: "TX", producer: null, source_url: null, details: [["Class, entry fee, added money", classes], ["Entries open", "Call the office"], ["Status", "Cancelled"]] });
  assert.deepEqual([r.kind, r.disciplines, r.added_money_cents, r.enter_how, r.contact, r.cancelled], ["jackpot", ["Barrel racing", "Breakaway roping"], 450000, "Call the office", null, true]);
  assert.equal(fromWpra({ ref: "1", name: "x", kind: null, details: null }).kind, "rodeo");
});
