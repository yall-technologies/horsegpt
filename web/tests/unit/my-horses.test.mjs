import { test } from "node:test";
import assert from "node:assert/strict";
import { readHorse, secondCopy } from "../../src/features/my-horses/domain/horse-form.ts";
import { changeOf } from "../../src/features/my-horses/domain/history-words.ts";
import { isBareId, ownRef, horsePage } from "../../lib/horse-ref.ts";

const TODAY = "2026-06-01";
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) [v].flat().forEach((x) => f.append(k, x)); return f; };
const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
const row = (o) => ({ id: 1, old_value: null, new_value: null, source: "user", changed_by: null, changed_at: "2026-01-01T00:00:00Z", ...o });

test("a horse needs only a name, and the rest is tidied", () => {
  assert.equal(readHorse(form({ name: "  " }), TODAY).field, "name");
  const { values } = readHorse(form({ name: " Sample  Dusty Echo ", breed: "aqha", jobs: ["ranch", "flying"], sex: "dragon" }), TODAY);
  assert.equal(values.name, "Sample Dusty Echo");
  assert.deepEqual(values.jobs, ["ranch"]);
  assert.equal(values.sex, null);
  assert.equal(values.sale_status, "not_for_sale");
});

test("foaling date and year must agree and can't be in the future", () => {
  const read = (o) => readHorse(form({ name: "Sample Horse", ...o }), TODAY);
  assert.equal(read({ foaled_on: "2019-04-02" }).values.foal_year, 2019);
  assert.equal(read({ foaled_on: "2019-04-02", foal_year: "2018" }).field, "foal_year");
  assert.equal(read({ foaled_on: "2026-06-02" }).field, "foaled_on");
  assert.equal(read({ foal_year: "19" }).field, "foal_year");
  assert.equal(read({ foal_year: "2027" }).values.foal_year, 2027);
});

test("the place is only written when the form shows it", () => {
  assert.equal("lives_at_text" in readHorse(form({ name: "Sample Horse" }), TODAY).values, false);
  assert.equal(readHorse(form({ name: "Sample Horse", lives_at_text: "" }), TODAY).values.lives_at_text, null);
});

test("the same horse twice is caught, but not against itself", () => {
  const owned = [{ id: "1", name: "Sample Dusty Echo", barn_name: "Dusty" }];
  assert.match(secondCopy(owned, { name: "SAMPLE DUSTY ECHO", barn_name: null }), /already have a horse called Dusty/);
  assert.equal(secondCopy(owned, { name: "Sample Dusty Echo", barn_name: "Dusty" }, "1"), null);
});

test("history reads in plain words", () => {
  assert.deepEqual(changeOf(row({ field: "sale_status", old_value: "for_sale", new_value: "sold" })), { id: 1, what: "Status", from: "For sale", to: "Sold (past horse)", how: "" });
  assert.equal(changeOf(row({ field: "jobs", new_value: '["ranch", "lesson"]' })).to, "Ranch work, Lessons");
  assert.deepEqual(changeOf(row({ field: "photo_path", old_value: "secret/path.jpg" })), { id: 1, what: "Main photo changed", from: null, to: null, how: "" });
});

test("horse page addresses", () => {
  assert.equal(ownRef(`a-${ID}`), ID);
  assert.equal(ownRef("39616"), null);
  assert.equal(isBareId(ID), true);
  assert.equal(isBareId(`a-${ID}`), false);
  assert.equal(horsePage(ID), `/horses/a-${ID}`);
});
