import { test } from "node:test";
import assert from "node:assert/strict";
import { registrationCascadeTargets } from "../../src/features/papertrail/domain/cascade.ts";

test("registration paper upload cascade updates StableBook PaperTrail StallionRow HerdBook BrandBook", () => {
  assert.deepEqual([...registrationCascadeTargets()], [
    "stablebook", "papertrail", "stallionrow", "herdbook", "brandbook",
  ]);
});
