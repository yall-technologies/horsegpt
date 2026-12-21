import { test } from "node:test";
import assert from "node:assert/strict";
import { countMoneyOnce } from "../../src/features/results-standings/domain/money-once.ts";
import { rememberName, lookupBarnName, oneMatchScore, undoName } from "../../src/features/results-standings/domain/name-memory.ts";
import { bear1989Bug, publicBadge, memberFirstOpen } from "../../src/features/results-standings/domain/match-veto.ts";
import { dedupeCrossOrg, moneyCountInvariant } from "../../src/features/results-standings/domain/run-dedupe.ts";
import { coverageFor, holdBucket } from "../../src/features/results-standings/domain/coverage-hold.ts";
import { confirmResult, flagOrAppeal, nonRegisteredMatch } from "../../src/features/results-standings/domain/verify-layer.ts";
import { simulateSidepotEarnings } from "../../src/features/results-standings/domain/earn-sim.ts";
import { equistatCascade } from "../../src/features/results-standings/domain/equistat-cascade.ts";
import { closePriorEdge, activeEdge } from "../../src/features/results-standings/domain/temporal-edge.ts";
import { STATBOOK_LIMITS } from "../../src/features/results-standings/config/statbook-limits.ts";

const HORSE = "11111111-1111-4111-8111-111111111111";
const RIDER = "99999999-9999-4999-8999-999999999999";

test("G3 money-once fingerprint drops a repeated Equi-Stat payout", () => {
  const row = { horseUuid: HORSE, resultOn: "2025-06-01", showLabel: "Red River", roundLabel: "1", place: 1, moneyCents: 25000 };
  const once = countMoneyOnce([row, row]);
  assert.equal(once.kept.length, 1);
  assert.equal(once.dropped, 1);
  assert.equal(once.uniqueCents, 25000);
});

test("G6/G7 Learning Name Memory and One Match Score", () => {
  const rows = rememberName([], { scopeId: RIDER, horseUuid: HORSE, alias: "Bear", aliasKind: "barn", score: 91 });
  assert.equal(lookupBarnName(rows, RIDER, "bear")?.horseUuid, HORSE);
  assert.equal(oneMatchScore([80, 91, 70]), 91);
  assert.equal(undoName(rows, "Bear", RIDER).length, 0);
});

test("biological veto stops the 1989 Bear mixed-record bug", () => {
  const blocked = bear1989Bug(
    { name: "Bear", foalYear: 1989, sire: "Docs Oak", dam: null, registered: true, competeYear: 1994 },
    { name: "Bear", foalYear: 2018, sire: "Frenchmans Guy", dam: null, registered: false, competeYear: 2024 },
    30,
  );
  assert.equal(blocked, true);
});

test("cross-org exact time+name run dedupe keeps money and count invariants", () => {
  const runs = [
    { horseUuid: HORSE, runOn: "2025-06-01", timeMs: 15120, nameKey: "bear", orgKey: "prca", moneyCents: 40000 },
    { horseUuid: HORSE, runOn: "2025-06-01", timeMs: 15120, nameKey: "bear", orgKey: "wpra", moneyCents: 40000 },
    { horseUuid: HORSE, runOn: "2025-06-01", timeMs: 15120, nameKey: "bear", orgKey: "equi_stat", moneyCents: 40000 },
  ];
  const got = dedupeCrossOrg(runs);
  assert.equal(got.duplicates, 2);
  assert.equal(moneyCountInvariant(got.kept, got.moneyCents, got.runCount), true);
});

test("coverage register and town-less holding bucket", () => {
  const cover = coverageFor([{ associationKey: "wpra", seasonKey: "2026", coverageStatus: "partial" }], "wpra", "2026");
  assert.equal(cover?.coverageStatus, "partial");
  const held = holdBucket([{ displayName: "Bear", nameKey: "bear", town: null }, { displayName: "Dash", nameKey: "dash", town: "Durant" }]);
  assert.equal(held.length, 1);
});

test("under 95 percent stays suggested for 72h member-first confirm", () => {
  assert.equal(publicBadge(91, STATBOOK_LIMITS.autoLinkMin), "suggested");
  assert.equal(memberFirstOpen(91, STATBOOK_LIMITS.confirmHours, STATBOOK_LIMITS.autoLinkMin), true);
  assert.equal(publicBadge(95, STATBOOK_LIMITS.autoLinkMin), "linked");
});

test("G10 non-registered match and G11 layered verification", () => {
  assert.equal(nonRegisteredMatch(false, true), "non_registered");
  assert.equal(confirmResult("member_upload", "producer"), "confirmed");
  assert.equal(flagOrAppeal("clear", "flag"), "flagged");
  assert.equal(flagOrAppeal("flagged", "appeal"), "appealed");
});

test("3-year backdated 4D/5D simulator uses money-once rows", () => {
  const sim = simulateSidepotEarnings([
    { horseUuid: HORSE, resultOn: "2024-06-01", showLabel: "Red River", roundLabel: "1", place: 1, moneyCents: 10000 },
    { horseUuid: HORSE, resultOn: "2020-06-01", showLabel: "Old Show", roundLabel: "1", place: 1, moneyCents: 90000 },
  ], 2026, STATBOOK_LIMITS.simulatorYears);
  assert.equal(sim.fromYear, 2023);
  assert.equal(sim.uniqueCents, 10000);
});

test("3-year simulator places 4D and 5D from winning time plus half-second cuts", () => {
  const OTHER = "22222222-2222-4222-8222-222222222222";
  const THIRD = "33333333-3333-4333-8333-333333333333";
  const FOURTH = "44444444-4444-4444-8444-444444444444";
  const FIFTH = "55555555-5555-4555-8555-555555555555";
  const runs = [
    { horseUuid: HORSE, resultOn: "2025-06-01", timeMs: 15000, potCents: 20000 },
    { horseUuid: OTHER, resultOn: "2025-06-01", timeMs: 15400, potCents: 20000 },
    { horseUuid: THIRD, resultOn: "2025-06-01", timeMs: 15900, potCents: 20000 },
    { horseUuid: FOURTH, resultOn: "2025-06-01", timeMs: 16400, potCents: 20000 },
    { horseUuid: FIFTH, resultOn: "2025-06-01", timeMs: 16900, potCents: 20000 },
  ];
  const sim = simulateSidepotEarnings([], 2026, STATBOOK_LIMITS.simulatorYears, runs, STATBOOK_LIMITS.halfSplitMs, STATBOOK_LIMITS.firstPct);
  assert.equal(sim.fourPays.some((row) => row.division === "1D" && row.horseUuid === HORSE), true);
  assert.equal(sim.fourPays.some((row) => row.division === "2D" && row.horseUuid === OTHER), true);
  assert.equal(sim.fivePays.some((row) => row.division === "5D" && row.horseUuid === FIFTH), true);
  assert.equal(sim.fourCents, 100000);
  assert.equal(sim.fiveCents, 100000);
});

test("Equi-Stat Report Upload Cascade Proof Test", () => {
  const proof = equistatCascade({
    horseUuid: HORSE,
    showTitle: "Red River Saturday",
    producerLabel: "Red River producer",
    resultOn: "2025-06-01",
    place: 1,
    moneyCents: 25000,
    roundLabel: "1",
  }, []);
  assert.equal(proof.publicEvent, true);
  assert.equal(proof.unclaimedProducer, true);
  assert.equal(proof.matchCandidate, true);
  assert.equal(proof.moneyOnce, true);
  assert.equal(proof.verifyLayer, "member_upload");
});

test("ridden_by and trained_by keep temporal valid_to history", () => {
  const start = [{ fromUuid: HORSE, relationType: "ridden_by", toUuid: RIDER, validTo: null, isActive: true }];
  const closed = closePriorEdge(start, HORSE, "ridden_by", "2026-06-13T12:00:00.000Z");
  assert.equal(closed[0]?.validTo, "2026-06-13T12:00:00.000Z");
  assert.equal(activeEdge(closed, HORSE, "ridden_by"), null);
  const trained = closePriorEdge(
    [{ fromUuid: HORSE, relationType: "trained_by", toUuid: RIDER, validTo: null, isActive: true }],
    HORSE, "trained_by", "2026-06-13T12:00:00.000Z",
  );
  assert.equal(trained[0]?.isActive, false);
});
