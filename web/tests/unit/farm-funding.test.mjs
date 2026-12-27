// FarmFund's rules: what a member's answers say, a program's dates, a loan's payments and Admin's lines of questions and papers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inParts } from "../../src/features/farm-funding/data/in-parts.ts";
import { inOrder } from "../../src/features/farm-funding/domain/application.ts";
import { ahead, bigLast, lastPaid, nextOf, totalOf } from "../../src/features/farm-funding/domain/loan.ts";
import { keepPick } from "../../src/features/farm-funding/domain/loss.ts";
import { fitOf, inState, isPast, isStale, lossDue, nextDue } from "../../src/features/farm-funding/domain/program.ts";
import { switchedOffNames } from "../../src/features/chat-ai/domain/tool-scope.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const TODAY = "2026-12-27";
const q = (key, want) => ({ key, ask: key, want, why: key });

test("answers say may fit only when every question is answered and none is against it", () => {
  const asks = [q("runs", "yes"), q("started", "no")];
  assert.deepEqual(fitOf(asks, {}), { state: "open", left: 2, against: [] });
  assert.equal(fitOf(asks, { runs: "yes" }).state, "open");
  assert.equal(fitOf(asks, { runs: "yes", started: "no" }).state, "may");
  const not = fitOf(asks, { started: "yes" });
  assert.deepEqual([not.state, not.left, not.against.map((x) => x.key)], ["not", 1, ["started"]]);
});
test("a yearly date rolls to next year, a set date doesn't, and one that hangs on a loss isn't shown as a date", () => {
  const p = (x) => ({ dueOn: null, dueMonth: null, dueDay: null, afterLoss: false, ...x });
  assert.equal(nextDue(p({ dueMonth: 12, dueDay: 27 }), TODAY), "2026-12-27");
  assert.equal(nextDue(p({ dueMonth: 3, dueDay: 1 }), TODAY), "2027-03-01");
  assert.equal(nextDue(p({ dueMonth: 2, dueDay: 29 }), TODAY), "2027-02-28");
  assert.equal(nextDue(p({ dueOn: "2026-12-01" }), TODAY), null);
  assert.equal(isPast({ dueOn: "2026-12-01", dueMonth: null }, TODAY), true);
  assert.equal(nextDue(p({ dueMonth: 3, dueDay: 1, afterLoss: true }), TODAY), null);
  assert.equal(lossDue(p({ dueMonth: 3, dueDay: 1, afterLoss: true }), "2026-07-04"), "2027-03-01");
  assert.equal(lossDue(p({ dueMonth: 3, dueDay: 1 }), "2026-07-04"), null);
});
test("a program with no states is for every state, and an old check says so", () => {
  assert.deepEqual([inState({ states: [] }, "TX"), inState({ states: ["OK"] }, "TX"), inState({ states: ["OK"] }, null)], [true, false, true]);
  assert.deepEqual([isStale({ checkedOn: null }, TODAY, 365), isStale({ checkedOn: "2025-12-27" }, TODAY, 365), isStale({ checkedOn: "2025-12-26" }, TODAY, 365)], [true, false, true]);
});
test("a loan's next and last payments, what is ahead, and a bigger last payment", () => {
  const pay = (n, interestCents, principalCents, paidOn = null) => ({ id: String(n), n, dueOn: `2027-0${n}-01`, interestCents, principalCents, leftCents: 0, paidOn });
  const loan = { payments: [pay(1, 500, 9500, "2027-01-01"), pay(2, 400, 9600), pay(3, 300, 9700)] };
  assert.equal(nextOf(loan).n, 2);
  assert.equal(lastPaid(loan).n, 1);
  assert.equal(totalOf(nextOf(loan)), 10_000);
  assert.deepEqual(ahead(loan), { count: 2, interestCents: 700, ends: "2027-03-01" });
  assert.equal(bigLast(loan), null);
  assert.equal(bigLast({ payments: [pay(1, 0, 10_000), pay(2, 0, 90_000)] }).n, 2);
  assert.equal(bigLast({ payments: [pay(1, 0, 10_000)] }), null);
  assert.deepEqual([nextOf({ payments: [] }), lastPaid({ payments: [] })], [null, null]);
});
test("applications still being put together come first, the nearest date on top", () => {
  const a = (name, status, dueOn) => ({ name, status, dueOn });
  assert.deepEqual(inOrder([a("sent", "sent", "2026-01-01"), a("none", "gathering", null), a("late", "gathering", "2027-05-01"), a("soon", "gathering", "2027-01-01")]).map((x) => x.name), ["soon", "late", "none", "sent"]);
});
test("changing a loss keeps its own horse or program when the list no longer has it", () => {
  const list = [{ id: "a", name: "Sample Dusty" }];
  assert.deepEqual(keepPick(list, "b", "Sample sold mare"), [...list, { id: "b", name: "Sample sold mare" }]);
  assert.equal(keepPick(list, "a", "other"), list);
  assert.equal(keepPick(list, null, "other"), list);
});
test("the assistant's program lookup starts off, also when Admin's list can't be read", () => {
  const m = /\('farm_programs', '([\w-]+)', '\w+', (true|false), (true|false), '\{(.*?)\}'/.exec(read("supabase/migrations/20261227040000_horsegpt_farmfund_rules.sql"));
  assert.deepEqual([m[1], m[2], m[3], m[4]], ["farm-funding", "false", "false", "find_programs"]);
  assert.match(read("src/features/chat-ai/config/agent-actions/index.ts"), /STARTS_OFF: string\[\] = \[[^\n]*"find_programs"\]/);
  assert.deepEqual([...switchedOffNames([], ["find_programs"])], ["find_programs"]);
});
test("no FarmFund screen or saved fact tells a member they qualify", () => {
  const facts = read("supabase/migrations/20261227040100_horsegpt_farmfund_programs.sql");
  assert.doesNotMatch(facts, /you qualify|you are eligible|you're eligible/i);
});
test("a very big barn's horses are read in parts the web address has room for, and one part that fails fails the list", async () => {
  const ADDRESS_ROOM = 8000, ids = Array.from({ length: 750 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  const door = async (some) => (encodeURIComponent(some.join(",")).length > ADDRESS_ROOM ? { rows: [], state: "error" } : { rows: some, state: "ok" });
  assert.equal((await door(ids)).state, "error");
  assert.deepEqual(await inParts(ids, door), { rows: ids, state: "ok" });
  assert.deepEqual(await inParts([], door), { rows: [], state: "ok" });
  assert.deepEqual(await inParts(ids, async (some) => (some.includes(ids[700]) ? { rows: [], state: "error" } : door(some))), { rows: [], state: "error" });
});
