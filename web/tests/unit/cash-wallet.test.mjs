// Yalls Cash: typed dollars, even shares, the words for a refusal, and what a payment becomes when the partner answers or doesn't.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEWEST_OF_EACH } from "../../src/features/accounts-signin/config/teen-activity.ts";
import { centsOf, dollarsOf, evenShare } from "../../src/features/plans-billing/domain/cash-money.ts";
import { cashError, lineTitle, signOf, stateWord } from "../../src/features/plans-billing/domain/cash-words.ts";
import { settlePayment } from "../../src/features/plans-billing/domain/settle-payment.ts";
import { movedTo } from "../../src/core/config/moved-screens.ts";
import { adminHostAllows, ADMIN_HOST, studioPathForHost } from "../../src/core/hosts.ts";

test("typed dollars become whole cents, and anything else is refused", () => {
  assert.deepEqual(["25", "$1,200.5", "0.01", "19.99"].map(centsOf), [2500, 120050, 1, 1999]);
  for (const bad of ["", "0", "-5", "1.999", "ten", "1e3"]) assert.equal(centsOf(bad), null, bad);
  assert.equal(dollarsOf(1999), "19.99");
});

test("an even split never asks for more than the bill", () => {
  assert.equal(evenShare(10000, 2, true), 3333);
  assert.equal(evenShare(10000, 3, false), 3333);
  assert.equal(evenShare(10000, 0, false), 0);
  for (const people of [1, 2, 3, 7, 20]) assert.ok(evenShare(9999, people, true) * people <= 9999);
});

test("a refusal is worded, with its number, and never shows a code", () => {
  assert.equal(cashError("HG_TOO_MUCH: $1,000.00"), "The most you can put here is $1,000.00.");
  assert.equal(cashError("HG_MONEY_OFF: sending money is not turned on"), "Sending money isn't turned on yet. No money moved.");
  for (const raw of ["HG_NEVER_SEEN: x", "", "constructor", "relation does not exist"]) assert.doesNotMatch(cashError(raw), /HG_|relation|undefined/);
});

test("history shows a plus or minus only where money moved", () => {
  assert.equal(signOf({ kind: "sent", state: "released" }), "-");
  assert.equal(signOf({ kind: "sent", state: "failed" }), "");
  assert.equal(signOf({ kind: "asked", state: "paid_other_way" }), "");
  assert.equal(signOf({ kind: "earned", state: "waiting" }), "");
  assert.equal(lineTitle({ kind: "was_asked", name: "Pat" }), "Pat asked you");
  assert.equal(stateWord("toString"), "Unknown");
});

test("a payment is done or failed only when the partner says so and it was written down", async () => {
  const kept = [];
  const record = async (a) => { kept.push(a); return true; };
  assert.equal(await settlePayment(async () => ({ paid: true, ref: "r1" }), record), "released");
  assert.equal(await settlePayment(async () => ({ paid: false, why: "no" }), record), "failed");
  assert.equal(await settlePayment(async () => { throw new Error("timed out"); }, record), "pending");
  assert.equal(kept.length, 2, "no answer records nothing");
  assert.equal(await settlePayment(async () => ({ paid: true, ref: "r2" }), async () => false), "pending");
});

test("the old pay screen opens the wallet, and staff can undo a sale on the admin site", () => {
  assert.equal(movedTo("/pay"), "/wallet");
  assert.equal(movedTo("/pay/intent"), undefined);
  assert.equal(studioPathForHost(ADMIN_HOST, "/admin/cash"), null);
  assert.equal(adminHostAllows("/wallet/reverse"), true);
  assert.equal(adminHostAllows("/wallet"), false);
});

test("everything a parent sees of a teen fits in the 1,000 rows the data service hands over", () => {
  const service = readFileSync(new URL("../../src/features/accounts-signin/services/teen-activity.ts", import.meta.url), "utf8");
  const kinds = service.match(/kind: ([^;]+);/)[1].split("|").length;
  assert.ok(kinds >= 11 && kinds * NEWEST_OF_EACH <= 1000, `${kinds} kinds at ${NEWEST_OF_EACH}`);
});
