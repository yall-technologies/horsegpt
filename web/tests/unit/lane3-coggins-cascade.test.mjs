import { test } from "node:test";
import assert from "node:assert/strict";
import { cogginsCascadeTargets } from "../../src/features/papertrail/domain/cascade.ts";

test("Coggins upload cascade reaches VetVault StableBook ShowDay ShowOffice HaulRoute BarnBoss StallionRow TradingPost DaySheet RanchSky", () => {
  assert.deepEqual([...cogginsCascadeTargets()], [
    "vetvault", "stablebook", "showday", "showoffice", "haulroute", "barnboss", "stallionrow", "tradingpost", "daysheet", "ranchsky",
  ]);
});
