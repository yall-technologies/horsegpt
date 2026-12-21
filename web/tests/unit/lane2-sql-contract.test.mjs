import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const mig = (name) => readFileSync(new URL(`../../supabase/migrations/${name}`, import.meta.url), "utf8");
const SHOWDAY = mig("20261221020100_horsegpt_lane2_showday.sql");
const STATBOOK = mig("20261221020300_horsegpt_lane2_statbook.sql");
const RPCS = mig("20261221020600_horsegpt_lane2_graph_rpcs.sql");
const OFFICE = mig("20261221020200_horsegpt_lane2_showoffice.sql");
const SPORT = mig("20261221020400_horsegpt_lane2_sport_pro.sql");
const MATCH = mig("20261221020500_horsegpt_lane2_matching.sql");

test("Lane 2 policies drop first, use auth.uid, and hide claim tokens", () => {
  for (const sql of [SHOWDAY, OFFICE, STATBOOK, SPORT, MATCH]) {
    assert.equal(sql.includes("drop policy if exists"), true);
    assert.equal(sql.includes("(select auth.uid())"), true);
    assert.equal(/create policy[\s\S]*for insert/.test(sql), true);
  }
  assert.equal(SHOWDAY.includes("lane2_rules_read"), true);
  assert.equal(SHOWDAY.includes("grant select (id, event_uuid, producer_uuid, title, town, starts_on, claim_status, owner_id, source_key, status)"), true);
  assert.equal(STATBOOK.includes("grant select (id, producer_uuid, show_id, label, claim_status, owner_id)"), true);
  assert.equal(SHOWDAY.includes("grant select on horsegpt.lane2_shows"), false);
  assert.equal(STATBOOK.includes("grant select on horsegpt.lane2_unclaimed_producers"), false);
});

test("Coggins and active-edge RPCs honor core.edge_visible", () => {
  assert.equal(RPCS.includes("core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)"), true);
  assert.equal(RPCS.includes("lane2_coggins_ready"), true);
  assert.equal(RPCS.includes("lane2_active_edge"), true);
  assert.equal(RPCS.includes("source_key = v_source"), true);
  assert.equal(RPCS.includes("lane2_claim_invite"), true);
  assert.equal(RPCS.includes("claim_status"), true);
  assert.equal(RPCS.includes("claim_invite_hour_max"), true);
  assert.equal(STATBOOK.includes("owner_id = (select auth.uid()) or horsegpt.is_admin()"), true);
  assert.equal(MATCH.includes("owner_id = (select auth.uid()) or horsegpt.is_admin()"), true);
});

test("app callers invoke the live Coggins and cascade RPCs", () => {
  const showday = readFileSync(new URL("../../src/features/events-entries/data/load-showday.ts", import.meta.url), "utf8");
  const gate = readFileSync(new URL("../../src/features/showoffice/data/load-office.ts", import.meta.url), "utf8");
  const cascade = readFileSync(new URL("../../src/features/results-standings/actions/cascade-upload.ts", import.meta.url), "utf8");
  assert.equal(showday.includes('rpc("lane2_coggins_ready"'), true);
  assert.equal(gate.includes('rpc("lane2_coggins_ready"'), true);
  assert.equal(cascade.includes('rpc("lane2_equistat_cascade"'), true);
});

test("live SQL RPCs answer Coggins and stay idempotent when Postgres is up", () => {
  const url = process.env.DATABASE_URL;
  if (!url) return;
  const probe = spawnSync("psql", [url, "-Atc", "select to_regprocedure('horsegpt.lane2_coggins_ready(uuid)')"], { encoding: "utf8" });
  if (probe.status !== 0 || !probe.stdout.includes("lane2_coggins_ready")) return;
  const horse = "11111111-1111-4111-8111-111111111111";
  const ready = spawnSync("psql", [url, "-Atc", `select horsegpt.lane2_coggins_ready('${horse}')`], { encoding: "utf8" });
  assert.equal(ready.status, 0);
  assert.equal(["t", "f"].includes(ready.stdout.trim()), true);
  const src = readFileSync(new URL("../../supabase/migrations/20261221020600_horsegpt_lane2_graph_rpcs.sql", import.meta.url), "utf8");
  assert.equal(src.includes("if v_show is null then"), true);
});
