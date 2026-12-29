// The barn app's own rules, each on a made-up barn: reading forms, pick lists, horses that stay apart, walked fields,
// service dates, streaks, report files, lists that come back by the month, and the barn TV's rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { carried, parseForm } from "../../src/features/barn-manager/domain/parse-form.ts";
import { commaKeys, labelOf, readList } from "../../src/features/barn-manager/domain/lists.ts";
import { apartWarnings } from "../../src/features/barn-manager/domain/apart.ts";
import { weatherNotes } from "../../src/features/barn-manager/domain/weather-notes.ts";
import { measure, outlinePath } from "../../src/features/barn-manager/domain/walked.ts";
import { serviceDue } from "../../src/features/barn-manager/domain/service.ts";
import { streak } from "../../src/features/barn-manager/domain/streak.ts";
import { toCsv } from "../../src/features/barn-manager/domain/csv.ts";
import { reportAsk } from "../../src/features/barn-manager/domain/report-ask.ts";
import { feedRows } from "../../src/features/barn-manager/domain/tv.ts";
import { comesBack, runsOn } from "../../lib/rounds.ts";
import { feedLineWords } from "../../lib/feed-deep.ts";
import { amountWords, unitWord } from "../../lib/unit-words.ts";
import { WORK_FORMS } from "../../src/features/barn-manager/domain/forms/work.ts";
import { readFileSync } from "node:fs";

const TZ = "America/Denver", ID = "11111111-1111-4111-8111-000000000001";
const form = (rows) => { const f = new FormData(); for (const [k, v] of rows) f.append(k, v); return f; };
const read = (fields, rows) => parseForm({ fields: fields.map((f) => ({ label: f.key, ...f })) }, form(rows), TZ);
const wrong = (field, value) => read([field], [[field.key, value]]).message;

test("a form reads money as cents, days once each, and an empty box as nothing", () => {
  const r = read([{ key: "price", kind: "money" }, { key: "days", kind: "days" }, { key: "note", kind: "text" }, { key: "on", kind: "check" }, { key: "at", kind: "when" }],
    [["price", "$1,204.50"], ["days", "3"], ["days", "1"], ["days", "3"], ["days", "9"], ["note", "  "], ["at", "2026-07-04T07:30"]]);
  assert.deepEqual(r.values, { price: 120450, days: [1, 3], note: null, on: false, at: r.values.at });
  assert.equal(new Date(r.values.at).toISOString(), "2026-07-04T13:30:00.000Z");
});
test("a form says what is wrong in plain words", () => {
  assert.equal(wrong({ key: "Bales", kind: "whole" }, "2.5"), "Bales: type a whole number.");
  assert.equal(wrong({ key: "Bales", kind: "number", min: 1 }, "0"), "Bales: it can't be less than 1.");
  assert.equal(wrong({ key: "Price", kind: "money" }, "-3"), "Price: it can't be less than 0.");
  assert.equal(wrong({ key: "Name", kind: "text", required: true }, " "), "Name: this one is needed.");
  assert.equal(wrong({ key: "Name", kind: "text", max: 3 }, "Four"), "Name: 3 letters is the most.");
  assert.equal(wrong({ key: "PIN", kind: "pin" }, "12a4"), "A PIN is 4 to 8 numbers.");
  assert.equal(wrong({ key: "File", kind: "file" }, "user/somebody/else.jpg"), "File: add the file again.");
});
test("a map spot needs both numbers, and has to be on earth", () => {
  const spot = (lat, lng) => read([{ key: "spot", kind: "spot" }], [["lat", lat], ["lng", lng]]);
  assert.deepEqual(spot("", "").values, { lat: null, lng: null });
  assert.deepEqual(spot("39.7", "-104.9").values, { lat: 39.7, lng: -104.9 });
  for (const bad of [["39.7", ""], ["95", "10"], ["abc", "10"]]) assert.equal(spot(...bad).ok, false);
});
test("only ids that travel with the form are carried", () => assert.deepEqual(carried(form([["with.barn_id", ID], ["with.empty", ""], ["name", "x"]])), { barn_id: ID }));

test("Admin's pick lists read the same way everywhere", () => {
  assert.deepEqual(readList("stall: Stall; arena=book: Arena; BAD KEY: x; stall: Again; hay: Hay = lb"), [{ key: "stall", label: "Stall", extra: "" }, { key: "arena", label: "Arena", extra: "book" }, { key: "hay", label: "Hay", extra: "lb" }]);
  assert.deepEqual(commaKeys("a, b_c, No, "), ["a", "b_c"]);
  assert.equal(labelOf([{ value: "hay", label: "Hay" }], "old_kind"), "Old kind");
});

test("horses that must stay apart are caught in one group, or in two that share a field at the same time", () => {
  const group = (id, ids, over = {}) => ({ id, name: id, animalIds: ids, placeId: "north", days: [1], outAt: "07:00", inAt: "12:00", ...over });
  const horses = [{ id: "a", name: "Pepper", sex: "mare" }, { id: "b", name: "Ace", sex: "gelding" }], pairs = [{ id: "p", animal_a: "a", animal_b: "b", reason: "They kick." }];
  const say = (groups, mares = false) => apartWarnings(groups, horses, pairs, mares).map((w) => w.text);
  assert.deepEqual(say([group("g", ["a", "b"])]), ["Pepper and Ace should stay apart but go out together. They kick."]);
  assert.equal(say([group("g", ["a"]), group("h", ["b"])]).length, 1);
  assert.equal(say([group("g", ["a"]), group("h", ["b"], { placeId: "south" })]).length, 0);
  assert.equal(say([group("g", ["a"]), group("h", ["b"], { outAt: "13:00", inAt: "17:00" })]).length, 0);
  assert.equal(say([group("g", ["a"]), group("h", ["b"], { days: [2] })]).length, 0);
  assert.equal(say([group("g", ["a"]), group("h", ["b"], { outAt: null, inAt: null })]).length, 1);
  assert.equal(say([group("g", ["a", "b"])], true).length, 2);
});
test("the weather only says what crosses a line Admin set", () => {
  const line = { heat: 90, cold: 20, wind: 35, rain: 60 };
  assert.deepEqual(weatherNotes({ temp: 70, wind: 5, rain: 0, low: 50 }, line), []);
  assert.deepEqual(weatherNotes({ temp: null, wind: null, rain: null, low: null }, line), []);
  assert.equal(weatherNotes({ temp: 95, wind: 40, rain: 80, low: 60 }, line).length, 3);
  assert.equal(weatherNotes({ temp: 10, wind: 0, rain: 0, low: 0 }, line).length, 1);
});
test("a walked square of 660 feet a side measures 10 acres and half a mile of fence", () => {
  const side = 660 / 364_567, wide = side / Math.cos((40 * Math.PI) / 180);
  const m = measure([{ lat: 40, lng: -105 }, { lat: 40 + side, lng: -105 }, { lat: 40 + side, lng: -105 + wide }, { lat: 40, lng: -105 + wide }]);
  assert.deepEqual(m, { acres: 10, fenceFeet: 2640 });
  assert.deepEqual(measure([]), { acres: 0, fenceFeet: 0 });
  assert.match(outlinePath([{ lat: 40, lng: -105 }, { lat: 40 + side, lng: -105 }, { lat: 40, lng: -105 + wide }], 100, 5), /^M5\.0 95\.0 L5\.0 5\.0 L95\.0 95\.0 Z$/);
});
test("a machine wants service by its hours or its days, whichever comes first", () => {
  const m = { meter: 240, meter_unit: "hours", service_every: 250, service_days: 180, serviced_at: 0, serviced_on: "2026-01-01" };
  assert.deepEqual(serviceDue(m, "2026-02-01", 14), { state: "fine", words: "10 hours to go, 149 days to go" });
  assert.equal(serviceDue({ ...m, meter: 251 }, "2026-02-01", 14).state, "due");
  assert.equal(serviceDue(m, "2026-06-25", 14).state, "soon");
  assert.equal(serviceDue({ ...m, service_every: null, service_days: null }, "2026-06-25", 14).state, "none");
});
test("a streak counts back from today, or from yesterday before today's chore is done", () => {
  assert.equal(streak(["2026-03-01", "2026-02-28", "2026-02-27"], "2026-03-01"), 3);
  assert.equal(streak(["2026-02-28", "2026-02-27"], "2026-03-01"), 2);
  assert.equal(streak(["2026-02-26"], "2026-03-01"), 0);
});
test("a report file can't run a formula, and odd addresses fall back", () => {
  const csv = toCsv({ columns: ["Who", "What"], rows: [["=HYPERLINK(1)", 'Hay, "two" string']] });
  assert.ok(!/(^|,)=/m.test(csv) && csv.includes('"Hay, ""two"" string"'));
  const ask = reportAsk({ report: "nope", from: "2026-09-09", to: "2026-05-31" }, "2026-06-01");
  assert.deepEqual([ask.to, ask.from], ["2026-05-31", "2026-05-01"]);
});

test("lists come back by the days, the month and the year, and the 31st lands on a short month's last day", () => {
  const every = (e, days = null) => ({ every: e, days, from: "2026-01-31" });
  const on = (r, day) => comesBack(r, r.from, day);
  assert.equal(on(every("monthly"), "2026-02-28"), true);
  assert.equal(on(every("monthly"), "2026-02-27"), false);
  assert.equal(on(every("quarterly"), "2026-04-30"), true);
  assert.equal(on(every("quarterly"), "2026-03-31"), false);
  assert.equal(on(every("yearly"), "2027-01-31"), true);
  assert.equal(on(every("days", 10), "2026-02-10"), true);
  assert.equal(on(every("days", 10), "2026-01-21"), false);
  assert.equal(on(every("none"), "2026-01-31"), true);
  assert.equal(on(every("none"), "2026-02-01"), false);
  assert.equal(runsOn({ days: [1], active: true, repeat: { every: "daily", days: null, from: "2026-01-31" } }, "2026-02-02"), true);
  assert.equal(runsOn({ days: [1], active: false }, "2026-02-02"), false);
});
test("a feed amount can be a range", () => assert.match(feedLineWords({ product: "Oats", amount: 1, to: 2, unit: "scoop", soaked: false, step: null }), /1 to 2 scoops?.*Oats|Oats.*1 to 2 scoops?/));
test("the barn TV draws one row for each horse, with every feeding in it", () => {
  const feed = (horse, time, place = "Stall 1") => ({ horse, place, time, fed: false, items: [] });
  const rows = feedRows({ state: "on", barn: "x", turnout: [], notes: [], feed: [feed("Pepper", "am"), feed("Ace", "am", "Stall 2"), feed("Pepper", "pm")] });
  assert.deepEqual(rows.map((r) => [r.name, r.cells.length]), [["Pepper", 2], ["Ace", 1]]);
});

test("stock is low by days left or at the order-more amount, whichever comes first", async () => {
  const { isLow } = await import("../../lib/barn-shared.ts");
  assert.equal(isLow({ daysLeft: 3, reorderDays: 7 }), true);
  assert.equal(isLow({ daysLeft: null, reorderDays: 7, onHand: 6, reorderAt: 10 }), true);
  assert.equal(isLow({ daysLeft: 30, reorderDays: 7, onHand: 11, reorderAt: 10 }), false);
  assert.equal(isLow({ daysLeft: null, reorderDays: 7, onHand: 0, reorderAt: null }), false);
});

test("a unit is said for one or for many, and a short one stays as it is", () => {
  assert.deepEqual([unitWord(1, "scoops"), unitWord(2, "scoop"), unitWord(40, "bale"), unitWord(1, "Bales"), unitWord(3, "lb"), unitWord(2, null)], ["scoop", "scoops", "bales", "Bale", "lb", ""]);
  assert.deepEqual([amountWords("6 bale"), amountWords("1 scoops"), amountWords("2.5 cup"), amountWords("a handful"), amountWords("")], ["6 bales", "1 scoop", "2.5 cups", "a handful", ""]);
});
test("a barn TV opens with nobody signed in, and barn work screens stay on the phone with no signal", () => {
  const proxy = readFileSync(new URL("../../proxy.ts", import.meta.url), "utf8");
  const open = [...proxy.match(/const PUBLIC = \[([\s\S]*?)\];/)[1].matchAll(/\/(\^(?:\\.|[^/\\])*)\//g)].map((m) => new RegExp(m[1]));
  assert.ok(open.some((r) => r.test("/tv")), "/tv asks for sign-in");
  const keep = new RegExp(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8").match(/const KEEP = (\/.+\/);/)[1].slice(1, -1));
  for (const path of ["/barn/feed", "/barn/stock", "/barn/team", "/barn/turnout", "/barn/checklists"]) assert.ok(keep.test(path), path);
  for (const path of ["/barn/billing", "/barn/settings", "/barn/clients"]) assert.equal(keep.test(path), false, path);
});

test("the chore form names a price only for people with money access, so saving without it can't clear one", () => {
  const boxes = form([["count_total", "12"], ["client_user_id", ID], ["charge_cents", "15"]]);
  const plain = parseForm(WORK_FORMS.choreMore, boxes, TZ).values, priced = parseForm(WORK_FORMS.choreMorePriced, boxes, TZ).values;
  assert.ok(!("charge_cents" in plain) && !("client_user_id" in plain));
  assert.deepEqual([plain.count_total, plain.points], [12, 0]);
  assert.deepEqual([priced.charge_cents, priced.client_user_id], [1500, ID]);
});
