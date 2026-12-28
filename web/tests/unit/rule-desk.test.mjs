// The rules page: finding, naming and checking a rule, and which pages an app switch closes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { alwaysOn, findRules, groupRules, isMoneyStop, onByPressesOnly, parseRuleValue, readRuleId, ruleHref, ruleName, ruleRange, ruleValueWords } from "../../src/features/admin-support/domain/rule-desk.ts";
import { plainRefusal } from "../../src/features/admin-support/domain/plain-refusal.ts";
import { appsOfPath, pathIsOff } from "../../src/core/switches/app-paths.ts";
import { SWITCHES } from "../../src/core/policy/switches.ts";
import { NAV } from "../../src/features/app-shell/config/nav.ts";

const rule = (more = {}) => ({ source: "ai", rule_key: "voice_queue_max", label: null, about: "How many wait on the phone.", category: "AI", kind: "integer", value: 20,
  min_value: 1, max_value: 200, max_length: null, nullable: false, unit: "notes", choices: [], owner_only: false, money: false, changed_at: null, changed_by_name: null, ...more });

test("a rule's address is read back, and anything else is refused", () => {
  assert.deepEqual(readRuleId(decodeURIComponent(ruleHref(rule()).split("rule=")[1])), { source: "ai", key: "voice_queue_max" });
  for (const bad of ["", "ai", ":x", "other:thing", "ai:<b>", `ai:${"x".repeat(99)}`]) assert.equal(readRuleId(bad), null, bad);
});
test("a rule without a name gets one in plain words", () => {
  assert.equal(ruleName(rule()), "Voice queue max");
  assert.equal(ruleName(rule({ label: "Voice notes kept" })), "Voice notes kept");
});
test("a search needs every word, and rules land in their groups", () => {
  const rows = [rule(), rule({ source: "switch", rule_key: "app_news", kind: "boolean", value: true }), rule({ source: "switch", rule_key: "stop_ai", kind: "boolean", value: false })];
  assert.deepEqual(findRules(rows, "voice PHONE").map((r) => r.rule_key), ["voice_queue_max"]);
  assert.equal(findRules(rows, "voice nothing").length, 0);
  assert.deepEqual(groupRules(rows).map(([g]) => g), ["AI", "Apps", "Switches"]);
});
test("a value is checked against its range, choices and kind", () => {
  assert.deepEqual(parseRuleValue(rule(), "30"), { value: 30 });
  assert.ok("error" in parseRuleValue(rule(), "300"));
  const pick = rule({ kind: "text", choices: ["on", "off"], min_value: null, max_value: null });
  assert.deepEqual(parseRuleValue(pick, "off"), { value: "off" });
  assert.deepEqual(parseRuleValue(pick, "maybe"), { error: "Pick one of: on, off." });
  assert.equal(ruleRange(rule()), "Allowed: 1 to 200 (notes).");
  assert.equal(ruleRange(pick), null);
});
test("values are said in plain words", () => {
  assert.deepEqual([true, false, null, 1200].map((v) => ruleValueWords(v)), ["On", "Off", "Empty", "1,200"]);
  assert.equal(ruleValueWords(5, "days"), "5 days");
});
test("signing in, help and Admin can never be turned off", () => {
  assert.equal(alwaysOn(rule({ source: "switch", choices: ["true"] })), true);
  assert.equal(alwaysOn(rule({ source: "switch" })), false);
  for (const path of ["/sign-in", "/admin/settings", "/support", "/help", "/safety", "/plans", "/account", "/legal/privacy", "/parent"]) assert.equal((appsOfPath(path)[0] ?? null), null, path);
});
test("a money switch that is off can't be planned or asked for; one that is on, and any other switch, can", () => {
  const sw = (more) => rule({ source: "switch", kind: "boolean", value: false, money: true, money_opens: true, ...more });
  assert.equal(onByPressesOnly(sw()), true);
  assert.equal(onByPressesOnly(sw({ value: true })), false);
  assert.equal(onByPressesOnly(sw({ money: false })), false);
  assert.equal(onByPressesOnly(rule({ source: "commerce", money: true })), false);
  assert.match(plainRefusal("HG_MONEY_ON: only the Owner turns on a money switch, with two presses"), /^Only the Owner can let money move, by pressing Save twice/);
});
test("a stop on money goes the other way: anyone puts it on, and only the Owner's presses lift it", () => {
  const stop = (value) => rule({ source: "switch", rule_key: "payout_freeze", kind: "boolean", value, money: true, money_opens: false });
  assert.equal(isMoneyStop(stop(true)), true);
  assert.equal(isMoneyStop(rule({ source: "switch", kind: "boolean", money: true, money_opens: true })), false);
  assert.equal(isMoneyStop(rule()), false);
  assert.equal(onByPressesOnly(stop(true)), true, "while it stops money, lifting it can't be planned");
  assert.equal(onByPressesOnly(stop(false)), false, "stopping money can be planned");
  assert.match(plainRefusal("HG_MONEY_STOP: x"), /^A stop on money can't be lifted this way\. The Owner turns it off/);
});
test("an app that is off closes its own pages and no others", () => {
  assert.equal(pathIsOff("/news/today?x=1", ["app_news"]), true);
  assert.equal(pathIsOff("/newsletter", ["app_news"]), false);
  assert.equal(pathIsOff("/horses", ["app_wiki"]), false);
  assert.equal(pathIsOff("/horse/42", ["app_wiki"]), true);
  assert.equal(pathIsOff("/news", []), false);
});
test("every app switch named here exists, and every page of the menu but the shared ones has its app", () => {
  const free = new Set(["/needs-you", "/notifications", "/claims", "/areas", "/account/card", "/apps"]);
  for (const n of NAV) {
    const app = appsOfPath(n.href)[0] ?? null;
    if (free.has(n.href)) assert.equal(app, null, n.href); else assert.ok(app && app in SWITCHES, `${n.href}: ${app}`);
  }
});
