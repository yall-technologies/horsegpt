import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRun, splitDelta } from "../../src/features/runclock/domain/practice-clock.ts";
import { weekMinutes } from "../../src/features/ridelog/domain/drill-log.ts";
import { assertNoBetting, scorePick } from "../../src/features/posttime/domain/fan-picks.ts";
import { trailMilesTenths } from "../../src/features/rideout/domain/trail-gps.ts";
import { clientsForRole, unclaimedCount } from "../../src/features/prodesk/domain/client-desk.ts";
import { readFileSync } from "node:fs";

test("RunClock formats a practice run and split", () => {
  assert.equal(formatRun(15420), "15.420");
  assert.equal(splitDelta(15420, 8120), 7300);
});

test("RideLog sums drill minutes", () => {
  assert.equal(weekMinutes([{ horseUuid: "h", drillLabel: "circles", minutes: 15 }, { horseUuid: "h", drillLabel: "pattern", minutes: 25 }]), 40);
});

test("PostTime stays BET-1 zero betting", () => {
  assert.equal(assertNoBetting({ raceLabel: "Race 4", pickLabel: "Dash", points: 10, betKind: "none" }), true);
  assert.equal(scorePick("Dash", "Dash", 10), 10);
});

test("RideOut GPS track returns a mile estimate", () => {
  const tenths = trailMilesTenths([{ lat: 33.9, lng: -96.4 }, { lat: 33.91, lng: -96.41 }]);
  assert.equal(tenths > 0, true);
});

test("ProDesk counts unclaimed clients by role", () => {
  const rows = [
    { clientUuid: "a", roleKind: "farrier", claimed: false },
    { clientUuid: "b", roleKind: "vet", claimed: true },
  ];
  assert.equal(clientsForRole(rows, "farrier").length, 1);
  assert.equal(unclaimedCount(rows), 1);
});

test("Lane 2 manifests declare the graph contract", () => {
  for (const app of ["events-entries", "showoffice", "results-standings", "runclock", "ridelog", "posttime", "rideout", "prodesk"]) {
    const text = readFileSync(new URL(`../../src/features/${app}/manifest.ts`, import.meta.url), "utf8");
    for (const field of ["ownedNodeTypes", "consumedNodeTypes", "emittedEvents", "graphPathways", "aiTools"]) {
      assert.equal(text.includes(`${field}:`), true, `${app} missing ${field}`);
    }
  }
});
