import { test } from "node:test";
import assert from "node:assert/strict";
import { feedLate, feedChanges, gradualPlan, FEED_SOURCES, sinceWord } from "../../lib/feed-deep.ts";

const base = { planId: "p", kind: "grain", product: "Ration balancer", amount: 3, unit: "lb", soaked: false, startsOn: null, stopsOn: null, createdOn: "2026-12-14", createdBy: "u1", replaces: null, was: null, gradual: null };

test("late: only unfed, today, more than 60 minutes after the usual time", () => {
  assert.equal(feedLate("morning", false, "08:00"), false);
  assert.equal(feedLate("morning", false, "08:01"), true);
  assert.equal(feedLate("morning", true, "11:00"), false);
  assert.equal(feedLate("morning", false, "11:00", false), false);
  assert.equal(feedLate("night", false, "20:59"), false);
});
test("changes: less grain, new product, added, stopped, old ones hidden", () => {
  const today = "2026-12-16"; // Wednesday
  const less = { ...base, id: "n", amount: 1, was: { product: "Ration balancer", amount: 3, unit: "lb", soaked: false }, replaces: "o" };
  const old = { ...base, id: "o", stopsOn: "2026-12-13", createdOn: "2026-11-01" };
  const added = { ...base, id: "a", kind: "supplement", product: "Joint supplement", amount: 1, unit: "scoop", createdOn: "2026-12-16" };
  const stopped = { ...base, id: "s", product: "Electrolytes", kind: "supplement", stopsOn: "2026-12-14", createdOn: "2026-10-01" };
  const ancient = { ...base, id: "x", createdOn: "2026-11-01" };
  const c = feedChanges([less, old, added, stopped, ancient], today);
  const texts = c.map((x) => x.text);
  assert.ok(texts.includes("NEW: 2 lb less grain (Ration balancer) since Mon"), texts.join("|"));
  assert.ok(texts.some((t) => t.startsWith("NEW: Joint supplement (1 scoop) added since today")));
  assert.ok(texts.includes("NEW: Electrolytes stopped since yesterday"));
  assert.equal(c.length, 3);
  assert.equal(c.find((x) => x.text.includes("less")).by, "u1");
});
test("changes: different product and soaked", () => {
  const swap = { ...base, id: "n", product: "Senior feed", was: { product: "Ration balancer", amount: 3, unit: "lb", soaked: false } };
  assert.match(feedChanges([swap], "2026-12-16")[0].text, /Senior feed instead of Ration balancer since Mon/);
  const soak = { ...base, id: "m", soaked: true, was: { product: "Ration balancer", amount: 3, unit: "lb", soaked: false } };
  assert.match(feedChanges([soak], "2026-12-16")[0].text, /now soaked/);
  assert.equal(sinceWord("2026-12-15", "2026-12-16"), "yesterday");
});
test("gradual plan: steps of 20 to 25 percent every other day, within 7 to 10 days", () => {
  const from = { kind: "grain", product: "Old feed", amount: 4, unit: "lb" }, to = { kind: "grain", product: "New feed", amount: 4, unit: "lb" };
  for (const days of [7, 8, 9, 10]) {
    const p = gradualPlan({ days, start: "2026-12-16", from, to });
    assert.ok(p.stepPct >= 20 && p.stepPct <= 25, `step ${p.stepPct}`);
    assert.ok(p.fullNewDay >= 7 && p.fullNewDay <= 10, `full ${p.fullNewDay}`);
    for (const r of p.rows.filter((x) => x.step < p.steps)) assert.equal(r.startsOn < r.stopsOn, true);
    const first = p.rows.filter((r) => r.step === 1);
    assert.equal(Math.round((first.find((r) => r.role === "new").amount + first.find((r) => r.role === "old").amount) * 100) / 100, 4);
    const final = p.rows.filter((r) => r.step === p.steps);
    assert.equal(final.length, 1); assert.equal(final[0].stopsOn, null); assert.equal(final[0].amount, 4);
  }
  const p = gradualPlan({ days: 8, start: "2026-12-16", from, to });
  assert.deepEqual(p.rows.filter((r) => r.role === "new").map((r) => r.amount), [1, 2, 3, 4]);
  assert.equal(p.oldStopsOn, "2026-12-15");
  assert.equal(gradualPlan({ days: 99, start: "2026-12-16", from, to }).steps, 5);
});
test("switch in progress is shown", () => {
  const g = { ...base, id: "g", startsOn: "2026-12-16", stopsOn: "2026-12-17", gradual: { step: 1, of: 4, pct: 25 } };
  assert.match(feedChanges([g], "2026-12-16")[0].text, /step 1 of 4, 25%/);
});
test("every source says where and when", () => {
  for (const s of FEED_SOURCES) { assert.ok(s.url.startsWith("https://") && s.label && s.supports && s.checked); }
});
