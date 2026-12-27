// Events and Entries: who can enter a class, and the newer event facts.
import assert from "node:assert/strict";
import test from "node:test";
import { blankLine, horseRuleWords, lineNotes, needsRegNumber, needsRiderAge, readLines, regWords } from "../../src/features/events-entries/domain/entry-lines.ts";
import { readClassRules, readEventRules } from "../../src/features/events-entries/domain/entry-rules.ts";
import { filterWords, finderHref, readFilters } from "../../src/features/events-entries/domain/filters.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const klass = (o = {}) => ({ id: ID, name: "Open", feeCents: 0, team: false, spotsLeft: null, offered: false, minAge: null, maxAge: null, membership: null, maxPerRider: null,
  registeredOnly: false, registry: null, minHorseAge: null, maxHorseAge: null, showYear: 2027, ...o });
const horse = (o = {}) => ({ id: "h", label: "Sample", papers: [], registered: true, foalYear: 2020, ...o });
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

test("class rules are said in words, and a horse outside the ages is warned about", () => {
  assert.deepEqual(horseRuleWords(klass({ registeredOnly: true, registry: "AQHA", minHorseAge: 3, maxHorseAge: 5 })), ["Registered horses only (AQHA)", "Horses 3 to 5 years old"]);
  assert.deepEqual(horseRuleWords(klass({ maxHorseAge: 5 })), ["Horses 5 years old and under"]);
  assert.match(lineNotes({ horse: "h" }, klass({ maxHorseAge: 5 }), horse()).join(" "), /This horse is 7 at this show/);
  assert.equal(lineNotes({ horse: "h" }, klass({ maxHorseAge: 7 }), horse()).length, 1);
});
test("extra fields are asked for only when the class needs them", () => {
  assert.equal(needsRiderAge(klass()), false);
  assert.equal(needsRiderAge(klass({ maxAge: 17 })), true);
  assert.equal(needsRegNumber(klass({ registeredOnly: true }), horse()), false);
  assert.equal(needsRegNumber(klass({ registeredOnly: true }), horse({ registered: false })), true);
  assert.equal(needsRegNumber(klass({ registeredOnly: true }), undefined), true);
  assert.deepEqual([regWords(false), regWords(true), regWords(null)], ["Unregistered", null, null]);
});
test("rider age and registration number are read safely", () => {
  const read = (o) => readLines(JSON.stringify([blankLine(0, { classId: ID, horse: ID, ...o })])).lines[0];
  assert.deepEqual([read({ riderAge: " 12 ", regNumber: " X1 " }).rider_age, read({ regNumber: " X1 " }).horse_reg_number], [12, "X1"]);
  assert.deepEqual([read({}).rider_age, read({ riderAge: "200" }).rider_age, read({ riderAge: "9.5" }).rider_age], [null, null, null]);
});
test("show office rules: registry, horse ages, cover and ground", () => {
  const { row } = readClassRules(form({ registered_only: "on", registry: "AQHA", min_horse_age: "3" }));
  assert.deepEqual([row.registered_only, row.registry, row.min_horse_age, row.max_horse_age], [true, "AQHA", 3, null]);
  assert.match(readClassRules(form({ min_horse_age: "70" })).error, /Horse ages/);
  assert.match(readClassRules(form({ min_horse_age: "5", max_horse_age: "3" })).error, /horse age/);
  const e = readEventRules(form({ cover: "Indoor", ground: "Sand" }));
  assert.deepEqual([e.cover, e.ground], ["Indoor", "Sand"]);
});
test("finder: arena filters keep only listed values and survive the address", () => {
  const lists = { disciplines: [], kinds: [], covers: ["Indoor"], grounds: ["Sand"], groups: ["AQHA"] };
  const f = readFilters({ cover: "indoor", ground: "Lava", group: "aqha" }, lists);
  assert.deepEqual(f, { cover: "Indoor", group: "AQHA" });
  assert.deepEqual(readFilters(Object.fromEntries(new URL(finderHref(f), "https://x.test").searchParams), lists), f);
  assert.equal(filterWords(f, (k) => k), "Indoor · AQHA");
});
