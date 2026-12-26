// The support desk's address choices, numbers in words, labels and sorting rules.
import test from "node:test";
import assert from "node:assert/strict";
import { deskChoice, deskHref, hoursWords, isId, parseLabels, ratingWords, staffWord } from "../../src/features/admin-support/domain/desk-view.ts";
import { parseRule, ruleWords } from "../../src/features/admin-support/domain/desk-rule.ts";

test("a bad address falls back to the usual desk", () => {
  assert.deepEqual(deskChoice({ status: "junk", who: "someone", days: "12" }), { tab: "open", who: "all", q: "", days: 30 });
  assert.deepEqual(deskChoice({ status: "closed", who: "me", q: "  saddle ", days: "90" }), { tab: "closed", who: "me", q: "saddle", days: 90 });
});

test("links keep only what differs from usual", () => {
  const c = deskChoice({});
  assert.equal(deskHref(c), "/admin/support");
  assert.equal(deskHref(c, { tab: "all", who: "nobody", q: "a b", days: 7 }), "/admin/support?status=all&who=nobody&q=a+b&days=7");
});

test("numbers read in words, never a made-up zero", () => {
  assert.equal(hoursWords(null), "No answers yet");
  assert.equal(hoursWords(0.4), "Under 1 hour");
  assert.equal(hoursWords(1.2), "1 hour");
  assert.equal(hoursWords(20.6), "21 hours");
  assert.equal(hoursWords(72), "3 days");
  assert.deepEqual(ratingWords(0, 0, 0), { main: "No ratings yet", sub: null });
  assert.deepEqual(ratingWords(3, 1, 0), { main: "3 good", sub: "1 okay, 0 bad" });
});

test("labels are split, lowered and limited", () => {
  assert.deepEqual(parseLabels("Billing, billing ,, Child"), { labels: ["billing", "child"] });
  assert.deepEqual(parseLabels(""), { labels: [] });
  assert.match(parseLabels("x").error, /2 to 40/);
  assert.match(parseLabels("aa,bb,cc,dd,ee,ff,gg,hh,ii,jj,kk").error, /10 labels/);
});

test("ids and staff words", () => {
  assert.equal(isId("6d942346-0621-4c24-8755-22932557e2d7"), true);
  assert.equal(isId("------------------------------------"), false);
  assert.equal(staffWord("owner"), "Owner");
  assert.equal(staffWord("support"), "helper");
});

const typed = { name: " Sample rule ", topics: ["plan"], words: "Refund, money\nrefund", child: "", urgency: "high", who: "", label: "Billing", order: "30", active: true };

test("a sorting rule is read from the form", () => {
  assert.deepEqual(parseRule(typed).rule, { name: "Sample rule", topics: ["plan"], words: ["refund", "money"], about_child: null,
    set_urgency: "high", assign_to: "", add_label: "billing", sort: 30, active: true });
  assert.equal(parseRule({ ...typed, child: "no" }).rule.about_child, false);
});

test("a rule that is wrong or does nothing is refused", () => {
  assert.match(parseRule({ ...typed, name: "a" }).error, /name/);
  assert.match(parseRule({ ...typed, words: "a" }).error, /2 letters/);
  assert.match(parseRule({ ...typed, order: "" }).error, /order/);
  assert.match(parseRule({ ...typed, order: "1.5" }).error, /order/);
  assert.match(parseRule({ ...typed, topics: ["nope"] }).error, /Reload/);
  assert.match(parseRule({ ...typed, urgency: "", label: "" }).error, /what the rule does/);
});

test("a rule is said in plain words", () => {
  const rule = { topics: ["safety"], words: [], about_child: true, set_urgency: "urgent", assign_name: "Sample Person", add_label: "child" };
  assert.deepEqual(ruleWords(rule, () => "Safety"), { when: "When the topic is Safety, and it is about a child", then: "mark it urgent, add the label child, give it to Sample Person" });
  assert.equal(ruleWords({ ...rule, topics: [], about_child: null }, String).when, "Every new ticket");
});
