import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { brandCascadeTargets } from "../../src/features/brandbook/domain/cascade.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261221031000_lane3_cascades.sql", import.meta.url), "utf8");

test("brand inspection cascade reaches HaulRoute and TradingPost", () => {
  assert.deepEqual([...brandCascadeTargets()], ["haulroute", "tradingpost"]);
});

test("brand cascade SQL writes inspection, haul roster, share, and graph edge", () => {
  const fn = sql.slice(sql.indexOf("create or replace function horsegpt.lane3_brand_cascade"));
  assert.match(fn, /update horsegpt\.brandbook_marks/);
  assert.match(fn, /insert into horsegpt\.haulroute_trips/);
  assert.match(fn, /insert into horsegpt\.haulroute_roster/);
  assert.match(fn, /insert into horsegpt\.haul_trip_shares/);
  assert.match(fn, /insert into core\.graph_edges/);
});
