// Unit tests for the health home page: what needs you, near reports, and a watch.   node --test tests/unit/horse-health-home.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { milesTo, nearAlerts } from "../../src/features/horse-health/domain/near-alerts.ts";
import { watchDay } from "../../src/features/horse-health/domain/watch-days.ts";
import { needsYou } from "../../src/features/horse-health/domain/needs-you.ts";
import { dueForHealth, nextByHorse } from "../../src/features/horse-health/domain/health-due.ts";

const BARN = { lat: 32.2, lng: -98.2 };
const report = (id, o = {}) => ({ id, disease: "EHV-1", state: "TX", county: null, reportedOn: "2026-12-20", title: "One horse sick", sourceName: "Sample state vet", sourceUrl: "https://example.test", addedOn: null, ...o });

test("a report counts by miles when both places are known, by state when they aren't", () => {
  const all = [report("far", { lat: 29.4, lng: -98.5 }), report("near", { state: "OK", lat: 32.7, lng: -98.2 }), report("state"), report("other", { state: "FL" })];
  assert.deepEqual(nearAlerts(all, BARN, "TX", 150).map((a) => a.id), ["near", "state"]);
  assert.deepEqual(nearAlerts(all, null, "TX", 150).map((a) => a.id), ["far", "state"]);
  assert.equal(milesTo(BARN, { lat: 33.2, lng: -98.2 }), 69);
});
test("a watch counts its first day as day 1 and says when it's over", () => {
  const w = { startsOn: "2026-12-20", endsOn: "2027-01-02" }, r = [{ date: "2026-12-19", temp: 104 }, { date: "2026-12-21", temp: 102.4 }, { date: "2026-12-22", temp: 100 }];
  const d = watchDay(w, r, "2026-12-22", 101.5);
  assert.deepEqual([d.day, d.days, d.over, d.checks, d.last.temp, d.fevers.length], [3, 14, false, 2, 100, 1]);
  assert.equal(watchDay(w, r, "2027-01-02", 101.5).over, false);
  assert.equal(watchDay(w, r, "2027-01-03", 101.5).over, true);
});
const plan = (o) => ({ id: "p", horseId: "h", horseName: "Sample", drug: "Bute", finished: false, missed: 0, supply: null, count: { planId: "p", given: 0 }, ...o });
test("urgent things come first, one refill for one bottle, and my own asks don't nag me", () => {
  const low = { left: 1, needed: 4, low: true };
  const got = needsYou({ papers: new Map(), calls: [], plans: [plan({ id: "a", supply: low }), plan({ id: "b", supply: low }), plan({ id: "c", missed: 2 }), plan({ id: "d", missed: 1, finished: true })],
    asks: [{ id: "1", mine: false, status: "waiting", asker: "Pat", horse: "Sample" }, { id: "2", mine: true, status: "waiting" }, { id: "3", mine: false, status: "no" }],
    notes: [{ id: "n", writer_name: "Dr. Sample", health_shares: { animal_id: "h" } }, { id: "gone", writer_name: "x", health_shares: { animal_id: "z" } }], alerts: [], names: new Map([["h", "Sample"]]) });
  assert.deepEqual(got.map((n) => n.key), ["missed-c", "refill-a", "ask-1", "note-n"]);
});
const DAYS = { health_due_vaccine_days: 30, health_due_coggins_days: 30, health_due_farrier_days: 7, health_due_deworm_days: 14, health_due_dental_days: 30, health_due_other_days: 14 };
const due = (category, dueOn, horseId = "h") => ({ category, dueOn, horseId, title: category });
test("each kind of care is due soon by its own number, and only health is listed", () => {
  const items = [due("farrier", "2027-01-05"), due("vaccine", "2027-01-05"), due("feed", "2026-12-26"), due("medicine", "2026-12-27"), due("dental", "2026-12-01")];
  assert.deepEqual(dueForHealth(items, "2026-12-26", DAYS).map((i) => i.category), ["vaccine", "dental"]);
  assert.equal(nextByHorse(items).get("h").category, "dental");
});
