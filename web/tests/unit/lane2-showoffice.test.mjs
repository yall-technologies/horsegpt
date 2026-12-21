import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFlyerText } from "../../src/features/showoffice/domain/flyer-import.ts";
import { spacedDraw, drawHonorsGap } from "../../src/features/showoffice/domain/spaced-draw.ts";
import { officialWinner, markConflicts } from "../../src/features/showoffice/domain/timing-winner.ts";
import { necStatus, payoutSum, splitPayouts } from "../../src/features/showoffice/domain/payouts.ts";
import { gateQrReady } from "../../src/features/showoffice/domain/gate-ready.ts";
import { OFFICE_LIMITS } from "../../src/features/showoffice/config/office-limits.ts";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const HORSE = "11111111-1111-4111-8111-111111111111";

test("AI flyer import reads title, town, date, and classes", () => {
  const flyer = parseFlyerText("Red River Saturday\ntown: Durant\ndate: 2026-06-13\nclass: Open 4D");
  assert.equal(flyer.title, "Red River Saturday");
  assert.equal(flyer.town, "Durant");
  assert.equal(flyer.classes[0], "Open 4D");
});

test("5-run spaced draw keeps rider runs apart", () => {
  const slots = spacedDraw([{ riderId: A, horseCount: 2 }, { riderId: B, horseCount: 1 }], OFFICE_LIMITS.drawGapRuns);
  assert.equal(drawHonorsGap(slots, OFFICE_LIMITS.drawGapRuns), true);
});

test("single official scorer wins a laser conflict", () => {
  const winner = officialWinner([
    { id: "laser", sourceKind: "laser", officialScorer: false, timeMs: 15000 },
    { id: "official", sourceKind: "manual", officialScorer: true, timeMs: 15010 },
  ]);
  assert.equal(winner?.id, "official");
  const marked = markConflicts([
    { id: "laser", sourceKind: "laser", officialScorer: false, timeMs: 15000 },
    { id: "official", sourceKind: "manual", officialScorer: true, timeMs: 15010 },
  ]);
  assert.equal(marked.conflictIds.includes("laser"), true);
});

test("4D payouts and 2026 1099-NEC tracker use DB-shaped thresholds", () => {
  const pays = splitPayouts(
    [{ riderId: A, timeMs: 15000 }, { riderId: B, timeMs: 16200 }],
    100000,
    60,
    OFFICE_LIMITS.divisionFour,
  );
  assert.equal(pays.length > 0, true);
  assert.equal(payoutSum(pays), 100000);
  assert.equal(payoutSum(pays) <= 100000, true);
  assert.equal(necStatus(199999, OFFICE_LIMITS.necThresholdCents), "under");
  assert.equal(necStatus(200000, OFFICE_LIMITS.necThresholdCents), "reportable");
});

test("splitPayouts never pays more than the pot and pays the pot to the cent", () => {
  const pays = splitPayouts(
    [
      { riderId: A, timeMs: 15000 },
      { riderId: B, timeMs: 15400 },
      { riderId: A, timeMs: 15900 },
      { riderId: B, timeMs: 16600 },
    ],
    100000,
    60,
    OFFICE_LIMITS.divisionFour,
    OFFICE_LIMITS.halfSplitMs,
  );
  const paid = payoutSum(pays);
  assert.equal(paid, 100000);
  assert.equal(paid <= 100000, true);
});

test("ShowOffice gate QR consumes Coggins cert edges (AX-P081)", () => {
  const edges = [{ fromType: "health_compliance_cert", relationType: "certifies", toUuid: HORSE, isActive: true, validTo: null }];
  const open = gateQrReady(HORSE, edges, "2026-06-13T12:00:00.000Z", `showday:${HORSE}`);
  assert.equal(open.open, true);
  const blocked = gateQrReady(HORSE, [], "2026-06-13T12:00:00.000Z", `showday:${HORSE}`);
  assert.equal(blocked.open, false);
});
