import test from "node:test";
import assert from "node:assert/strict";
import { evaluateHeartbeatStatus } from "../../src/core/observability/commandCenterSnapshot.ts";
import { plainStatus } from "../../src/features/admin-studio/domain/plain-status.ts";

const NOW = Date.parse("2026-12-24T04:00:00.000Z");

test("the Mac Studio only counts as working while its last report is fresh", () => {
  const at = (iso) => plainStatus(evaluateHeartbeatStatus(iso, NOW).status);
  assert.equal(at("2026-12-24T03:59:30.000Z"), "Working");
  assert.equal(at("2026-12-24T03:55:00.000Z"), "Not heard from lately");
  assert.equal(at("2026-12-20T04:00:00.000Z"), "Off");
});

test("no report is said plainly", () => {
  assert.equal(plainStatus(evaluateHeartbeatStatus(null, NOW).status), "Not heard from");
});

test("a check that gave no result is never called passed", () => {
  assert.doesNotMatch(plainStatus("neutral"), /pass/i);
});
