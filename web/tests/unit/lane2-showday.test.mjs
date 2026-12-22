import { test } from "node:test";
import assert from "node:assert/strict";
import { cogginsReady, entryReady } from "../../src/features/events-entries/domain/coggins-ready.ts";
import { attachPapers, cartReplay, packetQr, multiHorseCart } from "../../src/features/events-entries/domain/entry-cart.ts";
import { offlinePill, queueOffline } from "../../src/features/events-entries/domain/offline-outbox.ts";
import { SHOWDAY_LIMITS } from "../../src/features/events-entries/config/showday-limits.ts";

const HORSE = "11111111-1111-4111-8111-111111111111";
const EDGES = [{
  fromType: "health_compliance_cert",
  relationType: "certifies",
  toUuid: HORSE,
  isActive: true,
  validTo: null,
}];

test("Coggins cert UUID edges make ShowDay entry ready (AX-P048)", () => {
  assert.equal(cogginsReady(HORSE, EDGES, "2026-06-13T12:00:00.000Z"), true);
  const ready = entryReady({ horseUuid: HORSE, edges: EDGES, waiverAttached: true, nowIso: "2026-06-13T12:00:00.000Z" });
  assert.equal(ready.ready, true);
});

test("ShowDay cart auto-attaches Coggins and waiver and replays Idempotency-Key", () => {
  const papers = attachPapers(HORSE, HORSE);
  assert.equal(papers.every((p) => p.status === "attached"), true);
  const seen = new Set(["cart-1"]);
  assert.equal(cartReplay(seen, "cart-1"), "replay");
  assert.equal(cartReplay(seen, "cart-2"), "fresh");
});

test("ShowDay multi-horse cart counts sidepots, stalls, and RV spots", () => {
  const cart = multiHorseCart([
    { horseUuid: HORSE, classLabel: "Open", sidepot: "Youth", stallLabel: "A1", rvSpot: "RV-2" },
    { horseUuid: HORSE, classLabel: "Open", sidepot: null, stallLabel: null, rvSpot: null },
  ]);
  assert.equal(cart.count, 2);
  assert.equal(cart.sidepots, 1);
  assert.equal(cart.stalls, 1);
  assert.equal(cart.rv, 1);
});

test("offline packet queues IndexedDB outbox and shows Saved on phone pill", () => {
  const rows = queueOffline([], { id: HORSE, routeKey: "packet", payload: packetQr(HORSE), status: "queued" });
  assert.equal(rows.length, 1);
  assert.equal(offlinePill(false, 1), SHOWDAY_LIMITS.savedOnPhone);
  assert.equal(packetQr(HORSE).startsWith("showday:"), true);
});
