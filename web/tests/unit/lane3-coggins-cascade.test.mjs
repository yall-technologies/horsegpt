import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cogginsCascadeTargets } from "../../src/features/papertrail/domain/cascade.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261221041000_lane3_cascades.sql", import.meta.url), "utf8");

test("Coggins upload cascade reaches VetVault StableBook ShowDay ShowOffice HaulRoute BarnBoss StallionRow TradingPost DaySheet RanchSky", () => {
  assert.deepEqual([...cogginsCascadeTargets()], [
    "vetvault", "stablebook", "showday", "showoffice", "haulroute", "barnboss", "stallionrow", "tradingpost", "daysheet", "ranchsky",
  ]);
});

test("Coggins cascade SQL writes health rows, graph edges, and downstream records", () => {
  const fn = sql.slice(sql.indexOf("lane3_coggins_cascade"), sql.indexOf("lane3_registration_cascade"));
  assert.match(fn, /insert into horsegpt\.vetvault_records/);
  assert.match(fn, /insert into core\.graph_edges/);
  assert.match(fn, /insert into horsegpt\.daysheet_staff_reminders/);
  assert.match(fn, /insert into horsegpt\.barnboss_outbox/);
  assert.match(fn, /insert into horsegpt\.haulroute_trips/);
  assert.match(fn, /insert into horsegpt\.ranchsky_notes/);
  assert.match(fn, /lane3_emit_cascade/);
  assert.match(fn, /on conflict \(owner_id, cascade_kind, animal_id\) do nothing/);
  assert.match(fn, /a\.owner_id = v_uid/);
});
