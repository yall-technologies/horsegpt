import assert from "node:assert/strict";
import test from "node:test";
import { firstLow, lookOf, percentFull } from "../../src/features/ranchwatch/domain/device-now.ts";
import { amount } from "../../src/features/ranchwatch/domain/words.ts";

const now = Date.parse("2026-12-27T12:00:00Z");
const d = (more) => ({ last_value: null, last_state: null, last_at: "2026-12-27T11:00:00Z", low_at: null, high_at: null, state_wanted: null, quiet_hours: null, holds: null, ...more });
test("a device is low, high, wrong, quiet or fine by its last reading", () => {
  assert.equal(lookOf(d({ last_at: null, last_value: 1, low_at: 5 }), now), "none");
  assert.equal(lookOf(d({ last_value: 100, low_at: 100, high_at: 900 }), now), "low");
  assert.equal(lookOf(d({ last_value: 900, low_at: 100, high_at: 900 }), now), "high");
  assert.equal(lookOf(d({ last_value: 500, low_at: 100, high_at: 900 }), now), "fine");
  assert.equal(lookOf(d({ last_value: 0, low_at: 0 }), now), "low");
  assert.equal(lookOf(d({ last_state: "open", state_wanted: "shut" }), now), "state");
  assert.equal(lookOf(d({ last_state: "open" }), now), "fine");
  assert.equal(lookOf(d({ last_value: 500, quiet_hours: 1, last_at: "2026-12-27T10:59:59Z" }), now), "quiet");
  assert.equal(lookOf(d({ last_value: 500, quiet_hours: 1 }), now), "fine");
});
test("how full a tank is stays between 0 and 100", () => {
  assert.equal(percentFull(d({ last_value: 75, holds: 300 })), 25);
  assert.equal(percentFull(d({ last_value: 400, holds: 300 })), 100);
  assert.equal(percentFull(d({ last_value: 75 })), null);
  assert.equal(percentFull(d({ holds: 300 })), null);
});
test("a new tank or fence gets the usual low level, other kinds none", () => {
  const rules = { fenceVolts: 3000, tankLowPct: 25 };
  assert.deepEqual([firstLow("fence", null, rules), firstLow("water_tank", 500, rules), firstLow("fuel_tank", null, rules), firstLow("freezer", 500, rules)], [3000, 125, null, null]);
});
test("a reading is written with its unit", () => assert.deepEqual([amount(3200, "volts"), amount("-10", "°F"), amount(75.5, "%"), amount(4, null)], ["3,200 volts", "-10°F", "75.5%", "4"]));
