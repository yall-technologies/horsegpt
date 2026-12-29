// Every kind of cost and every vendor named has to be in the total. Where one would be left out there is no total.
import test from "node:test";
import assert from "node:assert/strict";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";
import { readAsk } from "../../src/features/chat-ai/domain/guided/cards/ask.ts";

const TODAY = "2026-12-29", part = (rows, more = {}) => ({ rows, failed: false, cut: false, ...more });
const spent = (id, date, kind, cents, vendor) => ({ id, date, kind, cents, vendor, notes: null, animalId: null, splits: [], fromRecord: false, receiptPath: null });
const records = {
  horses: part([{ id: "d", name: "Dusty Rose", barnName: "Dusty", breed: null, sex: null, color: null, foalYear: null, registryRef: null }]),
  expenses: part([spent("1", "2026-12-05", "feed", 12000, "Juniper Feed & Supply"), spent("2", "2026-12-20", "farrier", 9000, "Cody Vance"), spent("3", "2026-11-10", "vet", 30000, "Alder Clinic")], { start: "1900-01-01", end: "9999-12-31" }),
};
const total = (message) => cardsFor(message, records, TODAY, "America/Chicago")?.find((c) => c.id.startsWith("money-total"))?.text ?? null;

test("two kinds of cost and no spending verb leave no total of one of them", () => {
  for (const text of ["hay and vet bills this year", "money for the farrier and fuel", "total charge for feed, vet and farrier"]) {
    assert.equal(readAsk(text, TODAY).mixed, true, text);
    assert.equal(total(text), null, text);
  }
  assert.match(total("money on feed"), /^Your money records show \$120\.00 spent on Feed/);
});
test("a kind joined to a vendor is two totals, a kind from a vendor is one", () => {
  for (const text of ["how much did i spend on the vet and cody vance", "what did i pay cody vance plus the vet"]) assert.equal(total(text), null, text);
  assert.match(total("how much did i pay cody vance for the farrier"), /\$90\.00 spent on Farrier with Cody Vance/);
  assert.match(total("how much did i pay juniper feed & supply"), /\$120\.00 spent with Juniper Feed & Supply/, "the & and the feed are part of the name");
});
