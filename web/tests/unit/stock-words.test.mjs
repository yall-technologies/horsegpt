// Unit tests for the word lists, form reading, head counts and money of the stock app.   node --test tests/unit/stock-words.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { adminStatuses, keyFor, options, splitPairs, splitWords, statusFor, statusOf } from "../../src/features/cattle-stock/domain/words.ts";
import { cents, ids, whole } from "../../src/features/cattle-stock/domain/form.ts";
import { headIn, herdOptions } from "../../src/features/cattle-stock/domain/counts.ts";
import { billTotal, byKind, dollars, total } from "../../src/features/cattle-stock/domain/money.ts";
import { readSteps, readWeights } from "../../src/features/cattle-stock/domain/log-lines.ts";
import { stockProblem } from "../../src/features/cattle-stock/domain/problems.ts";
import { sellAbout, sellTitle } from "../../src/features/cattle-stock/domain/sell-facts.ts";

const ONE = "00000000-0000-4000-8000-000000000001", TWO = "00000000-0000-4000-8000-000000000002";
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };

test("a list is words without empties or doubles, with Other last and the member's own before it", () => {
  assert.deepEqual(splitWords("Cattle; goat;;Goat ; Other"), ["Cattle", "goat", "Other"]);
  assert.deepEqual(splitPairs("Cattle=283; bad; =4; Goat=150"), [["Cattle", "283"], ["Goat", "150"]]);
  const own = [{ id: "1", list: "kind", word: "Water buffalo", acts_as: null }, { id: "2", list: "sex", word: "Spayed", acts_as: null }];
  assert.deepEqual(options(["Cattle", "Other", "Goat"], own, "kind"), ["Cattle", "Goat", "Water buffalo", "Other"]);
});

test("a picked word is kept as its fixed key, or as other with the word beside it", () => {
  assert.deepEqual(keyFor("use", "team ROPING"), { key: "team_roping", other: null });
  assert.deepEqual(keyFor("kind", "Bison"), { key: "other", other: "Bison" });
  assert.deepEqual(keyFor("kind", "Other"), { key: "other", other: null });
  assert.deepEqual(keyFor("sex", " "), { key: null, other: null });
});

test("a status of one's own acts like one the app knows; one that says nothing is left out", () => {
  const list = adminStatuses("In use; Sick pen=Resting; Mystery; Resting");
  assert.deepEqual(list.map((s) => [s.word, s.acts_as]), [["In use", "active"], ["Sick pen", "resting"], ["Resting", "resting"]]);
  assert.deepEqual(statusFor("sick pen", list), { status: "resting", label: "Sick pen" });
  assert.deepEqual(statusFor("Sold", []), { status: "sold", label: null });
  assert.equal(statusFor("Mystery", list), null);
  assert.equal(statusOf({ status: "resting", status_label: "Sick pen" }), "Sick pen");
});

test("a form is read as whole numbers, cents and animal ids, and says when something is wrong", () => {
  assert.equal(whole(form({ n: "1,200" }), "n", 0, 5000), 1200);
  assert.equal(whole(form({}), "n", 0, 9), null);
  assert.ok(Number.isNaN(whole(form({ n: "2.5" }), "n", 0, 9)) && Number.isNaN(whole(form({ n: "10" }), "n", 0, 9)));
  assert.equal(cents(form({ p: "$1,250.50" }), "p"), 125050);
  assert.ok(Number.isNaN(cents(form({ p: "-5" }), "p")) && Number.isNaN(cents(form({ p: "ten" }), "p")));
  assert.deepEqual(ids(form({ a: [`${ONE},${TWO}`, ONE, "x"] }), "a"), [ONE, TWO]);
});

test("head in a herd counts animals still here, or the number typed", () => {
  const herds = [{ id: "h", name: "Pen 1", archived_at: null }, { id: "c", name: "North", head_only: 40, archived_at: null }, { id: "z", name: "Old", archived_at: "2026-01-01" }];
  const members = [{ herd_id: "h", stock_id: "a" }, { herd_id: "h", stock_id: "b" }, { herd_id: "z", stock_id: "a" }];
  const animals = [{ id: "a", status: "active" }, { id: "b", status: "sold" }];
  assert.deepEqual([...headIn(herds, members, animals)], [["h", 1], ["c", 40], ["z", 1]]);
  assert.deepEqual(herdOptions(herds, members, animals), [{ id: "h", name: "Pen 1", head: 1 }]);
});

test("money adds up in cents", () => {
  const costs = [{ cents: 12550, money_in: false, kind: "Feed" }, { cents: 90000, money_in: true, kind: "Sale" }, { cents: 20000, money_in: false, kind: "Vet" }, { cents: 10000, money_in: false, kind: "Feed" }];
  assert.deepEqual(total(costs), { spent: 42550, earned: 90000, left: 47450 });
  assert.deepEqual(byKind(costs), [["Feed", 22550], ["Vet", 20000]]);
  assert.equal(billTotal({ head: 10, runs: 45, per_head_cents: 2500, per_run_cents: 300, flat_cents: null }), 38500);
  assert.deepEqual([dollars(38500), dollars(38550)], ["$385", "$385.50"]);
});

test("a care list and chute weights read back what was written, and refuse what is not a weight", () => {
  assert.deepEqual(readSteps(JSON.stringify([{ kind: "Vaccine", product: "7-way", nextDays: 365, holdDays: 21 }, { product: "no kind" }, null])),
    [{ kind: "Vaccine", product: "7-way", nextDays: 365, holdDays: 21 }]);
  assert.deepEqual([readSteps("{"), readSteps("7")], [[], []]);
  const wide = { weight: 4000, scoreLow: 1, scoreHigh: 9 };
  assert.deepEqual(readWeights(form({ rows: `${ONE}=612:5.5\r\n${TWO}=580:\r\n` }), wide), [{ id: ONE, lb: 612, score: "5.5" }, { id: TWO, lb: 580, score: "" }]);
  assert.match(readWeights(form({ ids: ONE, lb: "9000" }), wide), /1 to 4,000/);
  assert.match(readWeights(form({ ids: ONE, lb: "600", score: "12" }), wide), /1 to 9/);
});

test("what the database refuses comes back in plain words, with the limit in it", () => {
  assert.match(stockProblem('duplicate key value violates unique constraint "stock_animals_tag_idx"'), /already an animal with that tag/);
  assert.equal(stockProblem("connection reset"), null);
  assert.doesNotMatch(stockProblem("HG_HERDS_FULL"), /\{n\}/);
  assert.match(stockProblem("HG_SALE_PRICE"), /Only someone who may see money/);
});

test("an ad says who is in it, the average weight and the youngest to the oldest", () => {
  const a = (sex, born_on, weight_lb, kind = "cattle") => ({ kind, kind_other: null, sex, sex_other: null, born_on, weight_lb, breed: null });
  const steers = [a("steer", "2025-12-01", 480), a("steer", "2026-04-01", 500)];
  assert.equal(sellTitle(steers), "2 steers");
  assert.equal(sellAbout(steers, "2026-12-10"), "2 steers.\nAverage weight 490 lb.\nAge: 8 months to 1 year.");
  assert.equal(sellAbout([...steers, a("cow", null, null)], "2026-12-10"), "2 steers, 1 cow.\nAverage weight 490 lb (2 of 3 weighed).\nAge: 8 months to 1 year (2 of 3 written down).");
  assert.equal(sellTitle([...steers, a(null, null, null, "goat")]), "3 animals");
});
