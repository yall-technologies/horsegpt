// Unit tests for the Travel and Weather apps: route, load, papers, warnings, upkeep, forms and the ground log.
// node --test tests/unit/travel.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { fuelCents, guessMiles, hoursWords, planDrive } from "../../src/features/travel-hauling/domain/route.ts";
import { checkLoad } from "../../src/features/travel-hauling/domain/load.ts";
import { judgePaper, noNumber, strictest } from "../../src/features/travel-hauling/domain/papers.ts";
import { haulWarnings } from "../../src/features/travel-hauling/domain/haul-weather.ts";
import { judgeInOutbreak, outbreakApplies, tripOutbreak, withOrders } from "../../src/features/travel-hauling/domain/outbreak.ts";
import { readOrder, stateCodes } from "../../src/features/travel-hauling/domain/outbreak-form.ts";
import { readForecast } from "../../lib/weather-core.ts";
import { readAlerts } from "../../src/features/travel-hauling/domain/official-alerts.ts";
import { current, dueState } from "../../src/features/travel-hauling/domain/upkeep.ts";
import { placeWords } from "../../src/features/travel-hauling/domain/place-words.ts";
import { RULE_FIELDS } from "../../src/features/travel-hauling/domain/entry-rule-form.ts";
import { centsIn, dayOrNull, isDay, isPhone, money, numberIn, text, textOrNull, timeOrNull, uuidOrNull } from "../../src/features/travel-hauling/domain/form.ts";
import { rainTotals, readNote } from "../../src/features/ranchsky/domain/ground-log.ts";

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const PACE = { roadPercent: 120, speedMph: 55, restHours: 4, restMinutes: 30, dayHours: 12 };

test("miles: Oklahoma City to Dallas is about 190 in a straight line, stretched by the road percent", () => {
  const okc = { lat: 35.4676, lng: -97.5164 }, dallas = { lat: 32.7767, lng: -96.797 };
  const straight = guessMiles([okc, dallas], 100);
  assert.ok(Math.abs(straight - 190) <= 3, `${straight}`);
  assert.ok(Math.abs(guessMiles([okc, dallas], 120) - straight * 1.2) <= 1);
  assert.equal(guessMiles([okc, null, dallas], 100), straight, "a stop with no spot on the map is passed over");
  assert.equal(guessMiles([okc, null], 100), null);
  assert.equal(guessMiles([], 100), null);
});

test("the drive: 550 miles at 55 is 10 hours with 2 rests; a rest on arrival isn't counted", () => {
  assert.deepEqual(planDrive(550, PACE), { miles: 550, driveHours: 10, restStops: 2, totalHours: 11, tooLong: false });
  assert.equal(planDrive(440, PACE).restStops, 1, "8 hours, rests every 4: one on the way");
  assert.equal(planDrive(20, PACE).restStops, 0);
  assert.equal(planDrive(0, PACE).restStops, 0);
  assert.equal(planDrive(660, PACE).tooLong, false, "exactly the day's limit");
  assert.equal(planDrive(661, PACE).tooLong, true);
});

test("hours in words, to the quarter hour, and fuel money", () => {
  assert.equal(hoursWords(9.25), "9 hours 15 minutes");
  assert.equal(hoursWords(1), "1 hour");
  assert.equal(hoursWords(0.5), "30 minutes");
  assert.equal(hoursWords(0.01), "15 minutes");
  assert.equal(hoursWords(1.99), "2 hours");
  assert.equal(fuelCents(550, 11, 350), 17_500);
});

test("the load: what's over, and what isn't known", () => {
  const ok = checkLoad({ emptyLb: 4000, maxLb: 7000 }, 10_000, [1100, 1000], 300, 0);
  assert.deepEqual(ok, { loadedLb: 6400, overTrailer: null, overTruck: null, missing: [] });
  const over = checkLoad({ emptyLb: 4000, maxLb: 6000 }, 5000, [1100, 1000], 300, 0);
  assert.equal(over.overTrailer, 400); assert.equal(over.overTruck, 1400);
  assert.equal(checkLoad({ emptyLb: 4000, maxLb: 6400 }, null, [1100, 1000], 300, 0).overTrailer, null, "exactly at the limit is not over");
  assert.deepEqual(checkLoad({ emptyLb: null, maxLb: null }, null, [], 0, 2).missing, ["trailer_empty", "trailer_max", "truck_tow", "horse_weights"]);
});

test("a paper is good, too old, missing, or runs out before the drive home", () => {
  assert.equal(judgePaper("2026-01-01", "2026-01-31", null, 30), "ok");
  assert.equal(judgePaper("2026-01-01", "2026-02-01", null, 30), "old");
  assert.equal(judgePaper("2026-01-01", "2026-01-30", "2026-02-02", 30), "runs_out");
  assert.equal(judgePaper("2026-01-01", "2026-01-30", "2026-01-31", 30), "ok");
  assert.equal(judgePaper(null, "2026-01-30", null, 30), "missing");
  assert.equal(judgePaper("2026-03-01", "2026-03-31", null, 30), "ok", "the clock change doesn't move a day");
  assert.equal(judgePaper("2026-02-01", "2026-01-31", null, 30), "after_leaving", "dated the day after they leave");
  assert.equal(judgePaper("2026-01-31", "2026-01-31", null, 30), "ok", "dated the day they leave");
});

test("the strictest state wins; a state with no number uses the general one and says so", () => {
  const rules = new Map([["TX", { state: "TX", cogginsDays: 365, certificateDays: 30 }], ["FL", { state: "FL", cogginsDays: 180, certificateDays: null }]]);
  assert.deepEqual(strictest(["TX", "FL"], rules, "cogginsDays", 365), { days: 180, states: ["FL"], allKnown: true });
  assert.deepEqual(strictest(["TX", "FL"], rules, "certificateDays", 30), { days: 30, states: ["TX", "FL"], allKnown: false });
  assert.deepEqual(strictest(["ZZ"], rules, "cogginsDays", 365), { days: 365, states: ["ZZ"], allKnown: false });
  assert.equal(strictest([], rules, "cogginsDays", 365), null);
  assert.deepEqual(noNumber(["TX", "FL", "ZZ"], rules, "certificateDays"), ["FL", "ZZ"], "a state with no number is named, and so is one with no rule");
});

const order = (state, fromStates, o = {}) => ({ id: `${state}-${fromStates}`, state, disease: "New World screwworm", fromStates, nextDoor: false, certificateDays: null, words: "w", zoneWords: null, sourceName: "s", sourceUrl: "https://x.gov", checkedOn: "2026-12-27", endsOn: null, active: true, ...o });
const HIT = ["AZ", "NM", "TX"];
const ORDERS = [order("ID", HIT, { certificateDays: 5 }), order("KY", HIT, { certificateDays: 3, endsOn: "2026-12-31" }), order("MI", HIT, { certificateDays: 5 }), order("MI", ["OK"], { certificateDays: 7, nextDoor: true }), order("IN", HIT)];

test("outbreak orders go by where the horse comes from, both ways, and an unread state means call first", () => {
  const texasIdaho = tripOutbreak(ORDERS, ["ID", "TX"], "2027-01-10");
  assert.deepEqual([texasIdaho.orders.map((o) => o.state), texasIdaho.found, texasIdaho.unread, texasIdaho.diseases], [["ID"], ["TX"], ["TX"], ["New World screwworm"]]);
  assert.equal(outbreakApplies(tripOutbreak(ORDERS, ["ID", "UT"], "2027-01-10")), false, "Utah to Idaho has no outbreak");
  assert.deepEqual(tripOutbreak(ORDERS, ["UT", "TX"], "2027-01-10").unread, ["UT", "TX"], "Texas to a state nobody read an order for");
  assert.deepEqual(tripOutbreak(ORDERS, ["KY", "TX"], "2026-12-31").orders.length, 1, "the order's last day");
  assert.deepEqual(tripOutbreak(ORDERS, ["KY", "TX"], "2027-01-01").unread, ["KY", "TX"], "a run-out order is not a green light");
  const next = tripOutbreak(ORDERS, ["MI", "OK"], "2027-01-10");
  assert.deepEqual([next.orders.map((o) => o.certificateDays), next.found, next.unread, next.diseases], [[7], [], [], ["New World screwworm"]], "next door: its own rule, but nobody else is told to call");
  assert.equal(outbreakApplies(tripOutbreak(ORDERS.map((o) => ({ ...o, active: false })), ["ID", "TX"], "2027-01-10")), false, "switched off");
});

test("an order only makes the certificate stricter, and nothing is a plain ok while one applies", () => {
  const need = { days: 30, states: ["TX"], allKnown: true };
  assert.deepEqual(withOrders(need, [ORDERS[0], ORDERS[1]]), { days: 3, states: ["KY"], allKnown: true });
  assert.deepEqual(withOrders(need, [ORDERS[4]]), need, "an order with no number leaves the days alone");
  assert.deepEqual(withOrders(need, []), need);
  assert.equal(withOrders(null, [ORDERS[0]]), null);
  assert.equal(judgeInOutbreak("2027-01-08", "2027-01-10", null, 5, true), "call_first");
  assert.equal(judgeInOutbreak("2027-01-01", "2027-01-10", null, 5, true), "old");
  assert.equal(judgeInOutbreak("2027-01-08", "2027-01-10", null, 5, false), "ok");
});

test("the outbreak form: states as codes, a real page, and what's missing in words", () => {
  assert.deepEqual(stateCodes("tx, NM and AZ, TX"), ["AZ", "NM", "TX"]);
  assert.equal(stateCodes("Texas"), null); assert.equal(stateCodes(""), null);
  const good = { from_states: "TX", disease: "Screwworm", words: "Call", source_name: "Page", source_url: "https://x.gov", certificate_days: "5", ends_on: "", active: "on" };
  assert.deepEqual(readOrder(form(good)), { disease: "Screwworm", words: "Call", source_name: "Page", source_url: "https://x.gov", from_states: ["TX"], certificate_days: 5, zone_words: null, ends_on: null, next_door: false, active: true });
  for (const [bad, says] of [[{ from_states: "ZZ" }, /two-letter/], [{ certificate_days: "500" }, /whole number/], [{ words: " " }, /Fill in/], [{ source_url: "http://x.gov" }, /https/], [{ ends_on: "2026-02-31" }, /real day/]])
    assert.match(readOrder(form({ ...good, ...bad })), says);
});

test("hauling weather warns at Admin's lines, and unknown numbers warn about nothing", () => {
  const lines = { heatF: 90, coldF: 20, rainPercent: 60 };
  const day = (o) => ({ highF: 70, lowF: 50, rainPct: 10, windMph: 5, ...o });
  assert.deepEqual(haulWarnings(day({}), lines), []);
  assert.match(haulWarnings(day({ highF: 90 }), lines)[0].words, /^Hot: up to 90/);
  assert.match(haulWarnings(day({ lowF: 20 }), lines)[0].words, /^Cold: down to 20/);
  assert.deepEqual(haulWarnings(day({ rainPct: 60 }), lines).map((w) => w.level), ["info"]);
  assert.match(haulWarnings(day({ windMph: 30 }), lines)[0].words, /30 mph/);
  assert.deepEqual(haulWarnings({ highF: null, lowF: null, rainPct: null, windMph: null }, lines), []);
  assert.match(haulWarnings(day({ highF: 88, feelsF: 110 }), lines)[0].words, /^Hot: feels like up to 110°F with the humidity/);
  assert.match(haulWarnings(day({ highF: 95, feelsF: 91 }), lines)[0].words, /^Hot: up to 95°F/, "dry heat never reads as cooler than it is");
  assert.deepEqual(haulWarnings(day({ highF: 82, feelsF: 85 }), lines), []);
});

test("a trip leaving today has a forecast and a warning; 88 degrees at 85 percent humidity warns", () => {
  const at = (day, hour, temperature, isDaytime = true) => ({ startTime: `${day}T${hour}:00:00-06:00`, isDaytime, temperature, temperatureUnit: "F", shortForecast: "Sunny", relativeHumidity: { value: 85 } });
  const daily = { properties: { periods: [at("2026-07-01", "06", 88), at("2026-07-01", "18", 74, false), at("2026-07-02", "06", 70)] } };
  const hourly = { properties: { periods: [at("2026-07-01", "09", 80), at("2026-07-01", "15", 88), at("2026-07-02", "15", 70)] } };
  const days = readForecast(null, daily, hourly, "2026-07-01", 7, true).days;
  assert.deepEqual(days.map((d) => d.date), ["2026-07-01", "2026-07-02"]);
  assert.ok(days[0].feelsF >= 105 && days[0].feelsF <= 112, `${days[0].feelsF}`);
  assert.match(haulWarnings(days[0], { heatF: 90, coldF: 20, rainPercent: 60 })[0].words, /^Hot: feels like/);
  assert.deepEqual(readForecast(null, daily, hourly, "2026-07-01").days.map((d) => d.date), ["2026-07-02"], "the other weather screens still start tomorrow");
});

test("official warnings: worst first, five at most, no tests or drills, what's cut is said, and a broken answer never reads as no warnings", () => {
  const f = (event, severity, status = "Actual") => ({ id: event, properties: { event, severity, status, headline: `${event} here`, instruction: " Stay home. " } });
  const got = readAlerts({ features: [f("Wind Advisory", "Moderate"), f("Test", "Extreme", "Test"), f("Tornado Warning", "Extreme")] });
  assert.deepEqual(got.alerts.map((a) => a.event), ["Tornado Warning", "Wind Advisory"]);
  assert.equal(got.alerts[0].severe, true); assert.equal(got.alerts[0].what, "Stay home."); assert.equal(got.alerts[0].cut, false); assert.equal(got.more, 0);
  const nine = readAlerts({ features: Array.from({ length: 9 }, (_, i) => f(`Alert ${i}`, "Minor")) });
  assert.deepEqual([nine.alerts.length, nine.more], [5, 4]);
  const long = readAlerts({ features: [{ properties: { event: "Flood", instruction: "a".repeat(601) } }] }).alerts[0];
  assert.deepEqual([long.what.length, long.cut], [600, true]);
  for (const bad of [null, {}, { features: "no" }, { features: [{}] }, { features: [null] }]) assert.equal(readAlerts(bad), null);
  assert.deepEqual(readAlerts({ features: [] }), { alerts: [], more: 0 }, "no warnings is an answer");
});

test("upkeep: the newest line of a kind counts, the soonest due is first, and today is not late", () => {
  assert.equal(dueState("2026-05-01", "2026-05-02", 30), "late");
  assert.equal(dueState("2026-05-02", "2026-05-02", 30), "soon");
  assert.equal(dueState("2026-06-01", "2026-05-02", 30), "soon");
  assert.equal(dueState("2026-06-02", "2026-05-02", 30), "ok");
  assert.equal(dueState(null, "2026-05-02", 30), "none");
  const line = (kind, due_on, created_at, label = null) => ({ kind, label, due_on, created_at });
  const got = current([line("tires", "2026-01-01", "2025-01-01"), line("tires", "2027-01-01", "2026-01-01"), line("other", null, "2026-01-01", "Awning"),
    line("other", "2026-08-01", "2026-02-01", "awning"), line("other", null, "2026-01-01", "Mats")]);
  assert.deepEqual(got.map((l) => [l.label ?? l.kind, l.due_on]), [["awning", "2026-08-01"], ["tires", "2027-01-01"], ["Mats", null]]);
});

test("the state rule form asks for each fact once, with its official page required", () => {
  assert.equal(new Set(RULE_FIELDS.map((f) => f.name)).size, RULE_FIELDS.length);
  assert.deepEqual(RULE_FIELDS.filter((f) => f.required).map((f) => f.name), ["coggins_words", "certificate_words", "source_name", "source_url"]);
});

test("form reading: text is cut, days, times and ids are real, numbers stay in bounds, dollars become cents", () => {
  assert.equal(text(form({ a: "  hello  " }), "a", 4), "hell");
  assert.equal(textOrNull(form({ a: "   " }), "a"), null);
  assert.equal(uuidOrNull(form({ a: "nope" }), "a"), null);
  assert.equal(dayOrNull(form({ a: "2026-02-28" }), "a"), "2026-02-28");
  for (const bad of ["2026-02-31", "2026-13-01", "02/28/2026", ""]) assert.equal(isDay(bad), false, bad);
  assert.equal(timeOrNull(form({ a: "06:30" }), "a"), "06:30");
  assert.equal(timeOrNull(form({ a: "24:00" }), "a"), null);
  assert.equal(numberIn(form({ a: "1,200" }), "a", 0, 5000), 1200);
  assert.equal(numberIn(form({ a: "" }), "a", 0, 5000), null);
  for (const bad of ["-1", "5001", "1.5", "ten"]) assert.equal(numberIn(form({ a: bad }), "a", 0, 5000), "bad", bad);
  assert.equal(centsIn(form({ a: "$3.55" }), "a"), 355);
  assert.equal(money(17_500), "$175"); assert.equal(money(355), "$3.55");
  assert.equal(isPhone("(555) 010-0000"), true); assert.equal(isPhone("call me"), false);
});

test("the ground log: what saves, what is asked for, and rain added up without snow's day or a future one", () => {
  const base = { kind: "rain", day: "2026-05-02", where: "", note: "", inches: 0.756 };
  assert.deepEqual(readNote(base, "2026-05-02"), { kind: "rain", noted_on: "2026-05-02", barn_label: null, note: "0.76 in", rain_in: 0.76 });
  assert.match(readNote({ ...base, kind: "toString" }, "2026-05-02"), /Pick what/);
  assert.match(readNote({ ...base, day: "2026-05-03" }, "2026-05-02"), /today or a day before/);
  assert.match(readNote({ ...base, day: null }, "2026-05-02"), /Pick the day/);
  assert.match(readNote({ ...base, inches: "bad" }, "2026-05-02"), /0 to 60/);
  assert.match(readNote({ ...base, inches: null }, "2026-05-02"), /Write a note/);
  const lines = [{ day: "2026-05-01", inches: 0.1 }, { day: "2026-05-02", inches: 0.2 }, { day: "2026-01-02", inches: 1 }, { day: "2025-05-02", inches: 9 }];
  assert.deepEqual(rainTotals(lines, "2026-05-02"), { month: 0.3, year: 1.3 });
});

test("a place says each state once", () => {
  assert.equal(placeWords("Ada, OK", ["OK"]), "Ada, OK");
  assert.equal(placeWords("Ada, Oklahoma 74820", ["OK"]), "Ada, Oklahoma 74820");
  assert.equal(placeWords("Ada, OK", ["TX", "OK"]), "Ada, OK, Texas");
  assert.equal(placeWords("Kansas City", ["KS"]), "Kansas City, Kansas");
  assert.equal(placeWords("OK Corral", ["AZ", "OK"]), "OK Corral, Arizona, Oklahoma");
  assert.equal(placeWords(null, ["TX", null]), "Texas");
  assert.equal(placeWords(" ", []), "");
});
