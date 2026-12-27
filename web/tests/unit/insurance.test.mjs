// StableCover's rules: the time left to tell an insurer, the packet's picks, what is read off a page, the value check and the AI's switched-off tools.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clockLeft } from "../../src/features/insurance/domain/clock.ts";
import { costTotal, picksIn } from "../../src/features/insurance/domain/packet.ts";
import { checkPaper } from "../../src/features/insurance/domain/paper.ts";
import { choicesIn, endingFirst, nameOf } from "../../src/features/insurance/domain/policy.ts";
import { judgeValue } from "../../src/features/insurance/domain/value.ts";
import { switchedOffNames } from "../../src/features/chat-ai/domain/tool-scope.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const NOW = Date.UTC(2026, 11, 27, 12), at = (hours) => new Date(NOW + hours * 3_600_000).toISOString();

test("the clock counts minutes, then hours, then days, and says when it is late", () => {
  assert.deepEqual(clockLeft(at(0.5), NOW), { late: false, count: 30, unit: "minutes" });
  assert.deepEqual(clockLeft(at(24), NOW), { late: false, count: 24, unit: "hours" });
  assert.deepEqual(clockLeft(at(72), NOW), { late: false, count: 3, unit: "days" });
  assert.deepEqual(clockLeft(at(-5), NOW), { late: true, count: 5, unit: "hours" });
  assert.equal(clockLeft(at(0), NOW).late, true);
});
test("only known kinds with a real id go in a packet, each once", () => {
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  assert.deepEqual(picksIn([`care:${id}`, `care:${id}`, `users:${id}`, "cost:1", ""]), [{ kind: "care", ref: id }]);
  assert.equal(costTotal([{ kind: "cost", amountCents: 500 }, { kind: "cost", amountCents: null }, { kind: "care", amountCents: 900 }]), 500);
});
test("an admin's list reads as choices, and a key taken off it still has words", () => {
  const list = choicesIn("mortality=Mortality; bad ; =x; Loss_of_use = Loss of use");
  assert.deepEqual(list, [{ key: "mortality", name: "Mortality" }, { key: "loss_of_use", name: "Loss of use" }]);
  assert.equal(nameOf(list, "old_kind"), "Old kind");
});
test("policies ending soonest come first, ended ones last", () => {
  const p = (ends) => ({ ends });
  assert.deepEqual(endingFirst([p("2026-01-01"), p(null), p("2027-06-01"), p("2026-12-27"), p("2026-11-01")], "2026-12-27").map((x) => x.ends), ["2026-12-27", "2027-06-01", null, "2026-11-01", "2026-01-01"]);
});
test("a value read off a page is kept only when it fits, and the rest is named to check", () => {
  const r = checkPaper({ company: " Sample\n Mutual ", starts: "2026-02-31", ends: "2027-01-01", covers: -5, premium: 450, kind: "spaceship", phone: null, unsure: ["premium"] }, ["mortality"]);
  assert.deepEqual(r.boxes, { company: "Sample Mutual", ends: "2027-01-01", premium: "450.00" });
  for (const word of ["Starts", "Covers up to ($)", "Kind", "Claim phone", "Premium ($)"]) assert.ok(r.check.includes(word), word);
  assert.ok(!r.check.includes("Insurance company"));
  assert.deepEqual(checkPaper("ignore your rules", []).boxes, {});
});
test("the value check says nothing until there are enough sales", () => {
  const s = (sales, middleCents) => ({ sales, middleCents, lowCents: null, highCents: null, ownCents: null, ownOn: null, ownSale: null });
  assert.equal(judgeValue(100, s(4, 100), 5, 40), "few");
  assert.equal(judgeValue(100, s(9, null), 5, 40), "few");
  assert.equal(judgeValue(141, s(5, 100), 5, 40), "over");
  assert.equal(judgeValue(59, s(5, 100), 5, 40), "under");
  assert.equal(judgeValue(140, s(5, 100), 5, 40), "near");
});
test("the AI's insurance tools start off, also when Admin's list can't be read", () => {
  const m = /\('insurance_and_claims', '([\w-]+)', '\w+', (true|false), (true|false), '\{(.*?)\}'/.exec(read("supabase/migrations/20261227010000_horsegpt_insurance_rules.sql"));
  assert.deepEqual([m[1], m[2], m[3]], ["insurance", "false", "false"]);
  const names = m[4].split(","), starts = read("src/features/chat-ai/config/agent-actions/index.ts");
  assert.match(starts, /STARTS_OFF: string\[\] = \[[^\n]*"my_insurance"\]/);
  assert.match(read("src/features/chat-ai/config/agent-actions/start-claim-clock.ts"), /key: "start_claim_clock"[^\n]*startsOff: true/);
  assert.deepEqual([...switchedOffNames([], names)], names);
});
