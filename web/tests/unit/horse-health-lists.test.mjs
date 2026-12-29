// Unit tests for Admin's health lists: what a line needs, and how the screens read it.   node --test tests/unit/horse-health-lists.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { STARTING_LISTS, toLists } from "../../src/features/horse-health/domain/lists.ts";
import { keyFor, readListData } from "../../src/features/horse-health/domain/list-fields.ts";

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(`d_${k}`, x); return f; };
const row = (o) => ({ id: o.key, label: o.key, data: {}, source_label: null, source_url: null, checked_on: null, active: true, sort: 0, ...o });

test("with no lists yet, the screens go by the starting ones", () => assert.equal(toLists([]), STARTING_LISTS));
test("a line that is off or missing its main number never reaches a screen", () => {
  const lists = toLists([
    row({ list: "vaccine", key: "on", data: { booster_months: 6 } }), row({ list: "vaccine", key: "off", active: false, data: { booster_months: 6 } }), row({ list: "vaccine", key: "blank" }),
    row({ list: "withdrawal", key: "no_names", data: { days: 7, match: [] } }), row({ list: "drug_group", key: "g", data: { match: ["Bute", " "], words: "Ask your vet." } }),
  ]);
  assert.deepEqual(lists.vaccines.map((v) => v.key), ["on"]);
  assert.equal(lists.withdrawals.length, 0);
  assert.deepEqual(lists.drugGroups[0].match, ["bute"]);
});
test("a changed vital range is used, and the rest stay as they were", () => {
  const v = toLists([row({ list: "vital", key: "temp", data: { low: 98, high: 101, urgent_low: null, urgent_high: 103 } })]).vitals;
  assert.deepEqual(v.temp, { low: 98, high: 101, urgentLow: null, urgentHigh: 103 });
  assert.equal(v.pulse.high, STARTING_LISTS.vitals.pulse.high);
});
test("a line says which box is wrong", () => {
  assert.match(readListData("withdrawal", form({ days: "", match: "bute" })), /Fill in "Days"/);
  assert.match(readListData("withdrawal", form({ days: "-1", match: "bute" })), /from 0 to/);
  assert.match(readListData("withdrawal", form({ days: "7", match: " , " })), /Medicine names/);
  assert.match(readListData("travel_rule", form({ state: "ZZ" })), /Pick "State"/);
  assert.match(readListData("vital", form({ low: "102", high: "99" })), /cross/);
});
test("names are split and tidied, and data the form doesn't know stays", () => {
  assert.deepEqual(readListData("withdrawal", form({ days: "7", match: "Bute, bute\nPhenylbutazone" }), { extra: 1 }), { extra: 1, days: 7, match: ["bute", "phenylbutazone"], note: null });
});
test("a kind only keeps boxes that exist", () => {
  const got = readListData("kind", form({ area: "health", tab: "", fields: ["findings", "made_up"] }));
  assert.equal(typeof got, "object");
  assert.deepEqual(got.fields, ["findings"]);
});
test("a new line gets a short key nobody has", () => {
  assert.equal(keyFor("West Nile", []), "west_nile");
  assert.equal(keyFor("West Nile", ["west_nile"]), "west_nile_2");
  assert.match(keyFor("3-way", []), /^[a-z][a-z0-9_]+$/);
});
