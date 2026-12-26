// Directory and Services: form boxes into values, money in cents, quote lines and totals, and the change mark.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve: (spec, ctx, next) => next(spec.startsWith("@/") ? new URL(`../../${spec.slice(2)}.ts`, import.meta.url).href : spec, ctx) });
const { boxes, linesTotal, list, money, quoteLines, text, whole } = await import("../../src/features/directory-services/domain/form-parts.ts");
const { change } = await import("../../src/features/directory-services/domain/numbers.ts");

const form = (o) => ({ get: (k) => [o[k]].flat()[0] ?? null, getAll: (k) => (o[k] === undefined ? [] : [o[k]].flat()) });
const rows = (...r) => form({ what: r.map((x) => x[0]), qty: r.map((x) => x[1]), price: r.map((x) => x[2]) });

test("boxes are trimmed, and a missing box is empty rather than the word null", () => {
  const f = form({ name: "  Sample Hill Farrier \n", pays: [" cash ", "", "  ", "check"] });
  assert.equal(text(f, "name"), "Sample Hill Farrier");
  assert.equal(text(f, "nothing"), "");
  assert.deepEqual(list(f, "pays"), ["cash", "check"]);
  assert.deepEqual(list(f, "nothing"), []);
  assert.deepEqual(boxes(f, ["name", "note"]), { name: "Sample Hill Farrier", note: "" });
});

test("a whole number is digits only, up to seven of them", () => {
  const of = (v) => whole(form({ n: v }), "n");
  assert.equal(of("0"), 0);
  assert.equal(of(" 24 "), 24);
  assert.equal(of("9999999"), 9999999);
  for (const bad of ["", "10000000", "-1", "+2", "1.5", "1e3", "0x10", "1,000", "twelve"]) assert.equal(of(bad), null, bad);
});

test("money is kept in whole cents", () => {
  const of = (v) => money(form({ p: v }), "p");
  for (const [typed, cents] of [["60", 6000], ["45.50", 4550], ["45.5", 4550], ["$1,250.75", 125075], ["0.29", 29], ["1.15", 115], ["19.99", 1999], ["0", 0], ["999999.99", 99999999]])
    assert.deepEqual(of(typed), { ok: true, value: cents }, typed);
  assert.deepEqual(of(""), { ok: true, value: null });
  assert.deepEqual(of("   "), { ok: true, value: null });
});

test("money that isn't a plain price is turned away with a plain sentence", () => {
  for (const bad of ["-5", "45.555", "1000000", "sixty", "60ish", "6e1", ".50"])
    assert.deepEqual(money(form({ p: bad }), "p"), { ok: false, error: "Prices are numbers only, like 60 or 45.50." }, bad);
});

test("quote lines skip empty rows, count one when no number is given, and add up to the cent", () => {
  const r = quoteLines(rows(["Trim", "3", "0.10"], ["", "", ""], [" Shoes ", "", "$180.20"], ["Look over", "1", "0"]));
  assert.deepEqual(r, { ok: true, value: [{ what: "Trim", qty: 3, cents: 10 }, { what: "Shoes", qty: 1, cents: 18020 }, { what: "Look over", qty: 1, cents: 0 }] });
  assert.equal(linesTotal(r.value), 18050);
  assert.equal(linesTotal([]), 0);
});

test("half a row is asked about, naming the row as it sits on screen", () => {
  const need = (n) => ({ ok: false, error: `Line ${n} needs both what it is and a price, like 60 or 45.50.` });
  assert.deepEqual(quoteLines(rows(["Trim", "1", ""])), need(1));
  assert.deepEqual(quoteLines(rows(["", "1", "40"])), need(1));
  assert.deepEqual(quoteLines(rows(["Trim", "1", "40"], ["", "", ""], ["Shoes", "1", "lots"])), need(3));
});

test("how many must be a whole number of at least one", () => {
  for (const qty of ["0", "-1", "1.5", "two"])
    assert.deepEqual(quoteLines(rows(["Trim", qty, "40"])), { ok: false, error: "Line 1: how many has to be a whole number." }, qty);
});

test("a quote with nothing on it is not sent", () => {
  const none = { ok: false, error: "Add at least one line with a price." };
  assert.deepEqual(quoteLines(form({})), none);
  assert.deepEqual(quoteLines(rows(["  ", "2", "  "])), none);
});

test("change against the days before shows its direction", () => {
  assert.equal(change(12, 7), "+5");
  assert.equal(change(7, 9), "-2");
  assert.equal(change(0, 0), "same");
  assert.equal(change(0, 3), "-3");
  assert.equal(change(1, 0), "+1");
});
