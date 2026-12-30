import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_ACTIVE_DEPARTMENTS,
  HEARTBEAT_ONLINE_MAX_AGE_S,
  HEARTBEAT_STALE_MAX_AGE_S,
  MS_PER_SECOND,
  REFRESH_INTERVAL_MS,
  WAVE_1_CHECKLIST_URL,
  aggregateCommandCenterSnapshot,
  evaluateHeartbeatStatus,
  normalizeCiStatus,
} from "../../src/core/observability/commandCenterSnapshot.ts";

const ROOT = new URL("../..", import.meta.url).pathname;

test("refresh interval and heartbeat threshold constants match contract", () => {
  assert.equal(REFRESH_INTERVAL_MS, 15_000);
  assert.equal(HEARTBEAT_ONLINE_MAX_AGE_S, 120);
  assert.equal(HEARTBEAT_STALE_MAX_AGE_S, 600);
  assert.equal(MS_PER_SECOND, 1_000);
});

test("evaluateHeartbeatStatus classifies online, stale, and offline boundaries", () => {
  const now = Date.parse("2026-12-23T02:00:00.000Z");

  const onlineZero = evaluateHeartbeatStatus("2026-12-23T02:00:00.000Z", now);
  assert.equal(onlineZero.status, "online");
  assert.equal(onlineZero.ageSeconds, 0);

  const onlineEdge = evaluateHeartbeatStatus("2026-12-23T01:58:00.000Z", now);
  assert.equal(onlineEdge.status, "online");
  assert.equal(onlineEdge.ageSeconds, 120);

  const staleStart = evaluateHeartbeatStatus("2026-12-23T01:57:59.000Z", now);
  assert.equal(staleStart.status, "stale");
  assert.equal(staleStart.ageSeconds, 121);

  const staleEdge = evaluateHeartbeatStatus("2026-12-23T01:50:00.000Z", now);
  assert.equal(staleEdge.status, "stale");
  assert.equal(staleEdge.ageSeconds, 600);

  const offlineStart = evaluateHeartbeatStatus("2026-12-23T01:49:59.000Z", now);
  assert.equal(offlineStart.status, "offline");
  assert.equal(offlineStart.ageSeconds, 601);

  const futureClamp = evaluateHeartbeatStatus("2026-12-23T02:01:00.000Z", now);
  assert.equal(futureClamp.status, "online");
  assert.equal(futureClamp.ageSeconds, 0);

  assert.deepEqual(evaluateHeartbeatStatus(null, now), { status: "offline", ageSeconds: null });
  assert.deepEqual(evaluateHeartbeatStatus(undefined, now), { status: "offline", ageSeconds: null });
  assert.deepEqual(evaluateHeartbeatStatus("invalid-iso", now), { status: "offline", ageSeconds: null });
});

test("normalizeCiStatus maps GitHub and workflow statuses deterministically", () => {
  assert.equal(normalizeCiStatus("success"), "passing");
  assert.equal(normalizeCiStatus("PASSED"), "passing");
  assert.equal(normalizeCiStatus("neutral"), "passing");
  assert.equal(normalizeCiStatus("pending"), "pending");
  assert.equal(normalizeCiStatus("in_progress"), "pending");
  assert.equal(normalizeCiStatus("queued"), "pending");
  assert.equal(normalizeCiStatus("failure"), "failing");
  assert.equal(normalizeCiStatus("error"), "failing");
  assert.equal(normalizeCiStatus("timed_out"), "failing");
  assert.equal(normalizeCiStatus("cancelled"), "failing");
  assert.equal(normalizeCiStatus(null), "unknown");
  assert.equal(normalizeCiStatus(""), "unknown");
  assert.equal(normalizeCiStatus("unrecognized"), "unknown");
});

test("aggregateCommandCenterSnapshot tolerates errors and produces safe fallbacks", () => {
  const syncedAt = "2026-12-23T02:00:00.000Z";
  const snap = aggregateCommandCenterSnapshot(
    {
      repo: new Error("GitHub timeout"),
      database: null,
      runner: new Error("Runner offline"),
      scorecards: undefined,
    },
    syncedAt,
  );

  assert.equal(snap.syncedAtIso, syncedAt);
  assert.equal(snap.refreshIntervalMs, REFRESH_INTERVAL_MS);
  assert.equal(snap.repo.status, "degraded");
  assert.equal(snap.repo.openPrCount, 0);
  assert.equal(snap.database.status, "unavailable");
  assert.equal(snap.runner.status, "offline");
  assert.equal(snap.scorecards.activeDepartments, DEFAULT_ACTIVE_DEPARTMENTS);
  assert.equal(snap.scorecards.checklistUrl, WAVE_1_CHECKLIST_URL);
  assert.equal(snap.warnings.length, 4);
});

test("aggregateCommandCenterSnapshot preserves live healthy payloads with zero warnings", () => {
  const syncedAt = "2026-12-23T02:05:00.000Z";
  const snap = aggregateCommandCenterSnapshot(
    {
      repo: {
        status: "live",
        owner: "yall-technologies",
        name: "horsegpt",
        defaultBranch: "main",
        latestCommitSha: "b186ff2",
        latestCommitMessage: "feat(admin): live command center",
        latestCommitAtIso: syncedAt,
        openPrCount: 1,
        openPrs: [
          {
            number: 54,
            title: "Live 15s Command Center",
            branch: "feat/realtime-15s-admin-command-center",
            url: "https://github.com/yall-technologies/horsegpt/pull/54",
            ciStatus: "passing",
            updatedAtIso: syncedAt,
            draft: false,
          },
        ],
        note: null,
      },
      database: { status: "healthy", migrationCount: 48, latencyMs: 19, backup: null, note: null },
      runner: {
        status: "online",
        host: "Andys-Mac-Studio",
        version: "v3-launchd-prepush-gate",
        lastHeartbeatIso: syncedAt,
        ageSeconds: 4,
        note: null,
      },
      scorecards: {
        buildProgressPct: 82,
        completedMilestones: 41,
        totalMilestones: 50,
        activeDepartments: 15,
        departmentAuditStatus: "passing",
        checklistUrl: WAVE_1_CHECKLIST_URL,
        summary: "All 15 departments green.",
      },
    },
    syncedAt,
  );

  assert.equal(snap.warnings.length, 0);
  assert.equal(snap.repo.latestCommitSha, "b186ff2");
  assert.equal(snap.repo.openPrs[0]?.ciStatus, "passing");
  assert.equal(snap.database.latencyMs, 19);
  assert.equal(snap.runner.status, "online");
  assert.equal(snap.scorecards.buildProgressPct, 82);
});

test("command-center API route enforces requireApiAdmin and private no-store cache headers", () => {
  const routeSrc = readFileSync(join(ROOT, "app/api/admin/command-center/route.ts"), "utf8");
  assert.match(routeSrc, /requireApiAdmin\(/);
  assert.match(routeSrc, /private, no-store/);
});
