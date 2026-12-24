import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const action = readFileSync(new URL("../../src/features/brandbook/actions/record-inspection.ts", import.meta.url), "utf8");

test("a brand inspection needs the certificate's date and never plans a trip", () => {
  assert.match(action, /Enter the date on the inspection certificate/);
  assert.match(action, /inspected_on: on/);
  assert.match(action, /eq\("owner_id", me\.userId\)/);
  assert.doesNotMatch(action, /cascade|trip/);
});
