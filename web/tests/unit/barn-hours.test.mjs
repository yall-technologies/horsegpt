import { test } from "node:test";
import assert from "node:assert/strict";
import { hoursOf, weekHours, hoursCsv, csvCell, handoffBody, isHandoff, handoffText, plannedHours, shiftHours, repeatWords, hm, ROLE_TABLE } from "../../lib/barn-hours.ts";

const dayOf = (iso) => iso.slice(0, 10);
const e = (u, a, b) => ({ userId: u, clockIn: a, clockOut: b });
test("hours: closed and open entries", () => {
  assert.equal(hoursOf(e("a", "2026-12-14T07:00:00Z", "2026-12-14T11:30:00Z")), 4.5);
  assert.equal(hoursOf(e("a", "2026-12-14T07:00:00Z", null), Date.parse("2026-12-14T09:00:00Z")), 2);
  assert.equal(hm(4.5), "4h 30m");
});
test("week report groups by person and day, skips other weeks", () => {
  const names = new Map([["a", "Sam R."], ["b", "Jo T."]]);
  const rows = weekHours([e("a", "2026-12-14T07:00:00Z", "2026-12-14T11:00:00Z"), e("a", "2026-12-14T13:00:00Z", "2026-12-14T15:30:00Z"), e("b", "2026-12-15T07:00:00Z", "2026-12-15T10:00:00Z"), e("b", "2026-12-07T07:00:00Z", "2026-12-07T10:00:00Z")], names, "2026-12-13", dayOf);
  assert.deepEqual(rows.map((r) => [r.name, r.total]), [["Jo T.", 3], ["Sam R.", 6.5]]);
  assert.equal(rows[1].days["2026-12-14"], 6.5);
});
test("CSV has a header, a row per person, a total row, and no formulas", () => {
  const rows = weekHours([e("a", "2026-12-14T07:00:00Z", "2026-12-14T11:00:00Z")], new Map([["a", "=cmd|' /C calc'!A0"]]), "2026-12-13", dayOf);
  const csv = hoursCsv(rows, "2026-12-13").split("\r\n");
  assert.equal(csv[0], "Person,2026-12-13,2026-12-14,2026-12-15,2026-12-16,2026-12-17,2026-12-18,2026-12-19,Total hours");
  assert.ok(csv[1].startsWith("'=cmd")); assert.equal(csv[2].startsWith("All people,0,4,"), true);
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
});
test("hand-off notes and shifts", () => {
  assert.equal(isHandoff(handoffBody("Rio is off her feed")), true); assert.equal(handoffText(handoffBody("hi ")), "hi");
  const s = { eventId: "1", userIds: ["a", "b"], date: "2026-12-16", start: "07:00", end: "15:30", title: "Shift" };
  assert.equal(shiftHours(s), 8.5); assert.equal(plannedHours([s, s]).get("a"), 17);
});
test("repeat words and roles", () => {
  assert.equal(repeatWords("weekly", [1, 4]), "Every Monday and Thursday"); assert.equal(repeatWords("daily", null), "Every day"); assert.equal(repeatWords("none", null), "Does not repeat");
  assert.equal(repeatWords("monthly", null), "Every month"); assert.equal(repeatWords("hourly", null, 6), "Every 6 hours"); assert.equal(repeatWords("weekly", [1], 2), "Every 2 weeks on Monday");
  assert.deepEqual(ROLE_TABLE.map((r) => r.role), ["owner", "manager", "staff", "farrier", "vet"]);
});
