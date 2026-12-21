import { test } from "node:test";
import assert from "node:assert/strict";
import { brandCascadeTargets } from "../../src/features/brandbook/domain/cascade.ts";

test("brand inspection cascade reaches HaulRoute and TradingPost", () => {
  assert.deepEqual([...brandCascadeTargets()], ["haulroute", "tradingpost"]);
});
