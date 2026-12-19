// StatBook W28: telemetry buckets and the health card lines (rates, read-time middle and slow end, averages, trend).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readBucket, percentileBucket, healthLines, TRACKED } from "../../src/features/results-standings/domain/telemetry.ts";

const row = (measure, dim, o = {}) => ({ measure, label: measure, unit: "x", how: "tracked", sort: o.sort ?? 1, dim,
  today: 0, today_n: 0, now_total: 0, now_n: 0, before_total: 0, before_n: 0, ...o });

test("read times fall in the first bucket they are under, else slower", () => {
  assert.equal(readBucket(40), "lt100");
  assert.equal(readBucket(100), "lt300");
  assert.equal(readBucket(2999), "lt3000");
  assert.equal(readBucket(9000), "slower");
});

test("middle and slow end come from bucket counts", () => {
  const c = new Map([["lt100", 50], ["lt300", 40], ["slower", 10]]);
  assert.equal(percentileBucket(c, 0.5), "under 100 ms");
  assert.equal(percentileBucket(c, 0.95), "over 3000 ms");
  assert.equal(percentileBucket(new Map(), 0.5), "none yet");
});

test("no-result searches show as a share of searches; averages divide by members; trend compares periods", () => {
  const lines = healthLines([
    row("searches", "", { sort: 1, today: 10, now_total: 40, before_total: 20 }),
    row("search_empty", "", { sort: 2, today: 1, now_total: 10, before_total: 10 }),
    row("follows_per_member", "", { sort: 21, now_total: 9, now_n: 2, before_total: 4, before_n: 2 }),
    row("challenges", "started", { sort: 29, now_total: 3, now_n: 3 }),
    row("challenges", "finished", { sort: 29, now_total: 1, now_n: 1 }),
  ]);
  assert.deepEqual(lines.map((l) => l.measure), ["searches", "search_empty", "follows_per_member", "challenges"]);
  const empty = lines[1];
  assert.equal(empty.today, "10%");
  assert.equal(empty.now, "25%");
  assert.equal(empty.before, "50%");
  assert.equal(empty.trend, "down");
  assert.equal(lines[2].now, "4.5");
  assert.equal(lines[2].trend, "up");
  assert.equal(lines[3].now, "4");
  assert.deepEqual(lines[3].parts, ["started 3", "finished 1"]);
});

test("read time line shows read counts with middle and slow end", () => {
  const [l] = healthLines([row("registry_read_ms", "lt100", { now_n: 9, now_total: 300 }), row("registry_read_ms", "slower", { now_n: 1, now_total: 5000 })]);
  assert.equal(l.now, "10 reads");
  assert.deepEqual(l.parts, ["middle under 100 ms", "slowest 5% over 3000 ms"]);
});

test("every tracked measure name is a plain database key", () => {
  for (const m of TRACKED) assert.match(m, /^[a-z][a-z0-9_]{1,40}$/);
});

test("the tracked list matches the database's tracked measures", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../../supabase/migrations/20261219073800_horsegpt_statbook_telemetry.sql", import.meta.url), "utf8");
  const inDb = [...sql.matchAll(/\('results-standings', '([a-z_]+)', '[^']+', '[a-z]+', 'tracked'/g)].map((m) => m[1]).sort();
  assert.deepEqual(inDb, [...TRACKED].sort());
});
