import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeFreeText } from "../../src/features/barnboss/domain/taxonomy.ts";
import { shareRoster } from "../../src/features/haulroute/domain/roster.ts";

test("free-text feed maps onto the canonical taxonomy", () => {
  const aliases = [{ raw: "senior feed", canonical: "Senior", kind: "feed" }];
  assert.equal(normalizeFreeText("Senior Feed", aliases, "feed"), "Senior");
  assert.equal(normalizeFreeText("custom mix", aliases, "feed"), "custom mix");
});

test("haul roster shares feed and pickup with the assigned hauler", () => {
  const rows = [
    { animalId: "a", feedNotes: "Senior", pickupNotes: "Gate 2", hauler: "Kim", companion: "Lee" },
    { animalId: "b", feedNotes: "Grass", pickupNotes: "Barn", hauler: "Pat", companion: "Kim" },
  ];
  assert.equal(shareRoster(rows, "Kim").length, 2);
});
