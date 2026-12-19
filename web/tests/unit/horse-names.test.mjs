// Walkthrough 2.98 / 2.100 / 2.99: one value per breed, barn names split, duplicate horses caught.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeBreed, splitBarnName, findDuplicate, sameName } from "../../lib/horse-names.ts";

test("breed spellings land on one value", () => {
  for (const b of ["QH", "quarterhorse", "Quarter Horses", "AQHA", "quarter horse", "Quarter Horse"]) assert.equal(normalizeBreed(b), "Quarter Horse", b);
  assert.equal(normalizeBreed("apha"), "Paint Horse");
  assert.equal(normalizeBreed("TB"), "Thoroughbred");
  assert.equal(normalizeBreed("Kiger  Mustang cross"), "Kiger Mustang cross"); // unknown: kept, tidied
  assert.equal(normalizeBreed(""), null);
});

test("barn name 'X or Y' keeps X as the barn name", () => {
  assert.deepEqual(splitBarnName("Baby Bear or crook"), { barn: "Baby Bear", also: ["crook"] });
  assert.deepEqual(splitBarnName("Halo"), { barn: "Halo", also: [] });
  assert.deepEqual(splitBarnName("Tess / Tessie"), { barn: "Tess", also: ["Tessie"] });
  assert.equal(splitBarnName("  ").barn, null);
});

test("a second copy of a horse is found, the same horse is not", () => {
  const rows = [{ id: "1", name: "SAMPLE NOBLE GROVE", barn_name: "Bear" }, { id: "2", name: "Morning Mesa", barn_name: null }];
  assert.equal(findDuplicate(rows, "Sample Noble Grove", null)?.id, "1");
  assert.equal(findDuplicate(rows, "Morning  Mesa!", null)?.id, "2");
  assert.equal(findDuplicate(rows, "New Horse", "bear")?.id, "1");
  assert.equal(findDuplicate(rows, "SAMPLE NOBLE GROVE", "Bear", "1"), null); // editing Bear himself
  assert.equal(findDuplicate(rows, "Kite", null), null);
  assert.ok(sameName("Baby Bear", "babybear"));
});
