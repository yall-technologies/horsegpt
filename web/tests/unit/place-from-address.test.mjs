// Directory: town from the address when the town field is empty.
import { test } from "node:test";
import assert from "node:assert/strict";
import { placeFromAddress } from "../../lib/directory-core.ts";

test("street, town, state zip", () => {
  assert.deepEqual(placeFromAddress("123 Main St, Weatherford, TX 76086"), { city: "Weatherford", state: "TX" });
  assert.deepEqual(placeFromAddress("4 Ranch Rd, Stephenville, tx 76401-1234, USA"), { city: "Stephenville", state: "TX" });
  assert.deepEqual(placeFromAddress("Ocala, FL"), { city: "Ocala", state: "FL" });
});
test("can't tell -> nulls, never a street as a town", () => {
  assert.deepEqual(placeFromAddress(null), { city: null, state: null });
  assert.deepEqual(placeFromAddress("123 Main St"), { city: null, state: null });
  assert.deepEqual(placeFromAddress("123 Main St, TX 76086"), { city: null, state: "TX" });
});
