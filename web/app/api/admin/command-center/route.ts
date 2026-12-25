import { NextResponse } from "next/server";
import { requireApiAdmin } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";
import { readProgress } from "@core/observability/read-progress";
import { readChecks } from "@core/observability/read-checks";
import { readRepo } from "@core/observability/read-repo";
import { readRunnerJobs } from "@core/observability/read-runner";
import {
  DEFAULT_ACTIVE_DEPARTMENTS,
  WAVE_1_CHECKLIST_URL,
  aggregateCommandCenterSnapshot,
  evaluateHeartbeatStatus,
  type AuditReadinessStatus,
  type CommandCenterDatabaseSnapshot,
  type CommandCenterRunnerSnapshot,
  type CommandCenterScorecardsSnapshot,
} from "@core/observability/commandCenterSnapshot";

export const dynamic = "force-dynamic";

const DEFAULT_RUNNER_HOST = "Andys-Mac-Studio";

type SettingRecord = { key: string; value: unknown };

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}
function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}
function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function parseAuditStatus(v: unknown): AuditReadinessStatus {
  const s = asString(v)?.toLowerCase();
  if (s === "passing" || s === "pass" || s === "green") return "passing";
  if (s === "attention" || s === "warn" || s === "failing") return "attention";
  return "unknown";
}

async function fetchDbBackedTelemetry(): Promise<{
  database: CommandCenterDatabaseSnapshot;
  runner: CommandCenterRunnerSnapshot;
  scorecards: CommandCenterScorecardsSnapshot;
}> {
  const startMs = performance.now();
  const sb = await supabaseServer();
  const { data: rows, error: pingError } = await sb
    .from("system_settings")
    .select("key,value")
    .in("key", ["mac_studio_runner_heartbeat", "command_center_scorecards"]);
  const latencyMs = Math.max(0, Math.round(performance.now() - startMs));

  const [{ data: changes }, progress, jobs, checks] = await Promise.all([sb.rpc("admin_change_count"), readProgress(sb), readRunnerJobs(), readChecks()]);

  const map = new Map<string, unknown>();
  if (Array.isArray(rows)) {
    for (const row of rows as SettingRecord[]) map.set(row.key, row.value);
  }

  const migrationCount = asNumber(changes);

  const database: CommandCenterDatabaseSnapshot = pingError
    ? { status: "degraded", migrationCount, latencyMs, note: "The database answered with an error." }
    : {
        status: "healthy",
        migrationCount,
        latencyMs,
        note: migrationCount === null ? "The number of database changes couldn't be read." : null,
      };

  const hbObj = asRecord(map.get("mac_studio_runner_heartbeat"));
  const lastHeartbeatIso = asString(hbObj?.last_heartbeat_iso) ?? asString(process.env.MAC_STUDIO_HEARTBEAT_ISO);
  const hbEval = evaluateHeartbeatStatus(lastHeartbeatIso);
  const runner: CommandCenterRunnerSnapshot = {
    status: hbEval.status,
    host: asString(hbObj?.host) ?? asString(process.env.MAC_STUDIO_HOST) ?? DEFAULT_RUNNER_HOST,
    version: asString(hbObj?.version) ?? asString(process.env.MAC_STUDIO_VERSION) ?? null,
    lastHeartbeatIso,
    ageSeconds: hbEval.ageSeconds,
    jobs: jobs ?? [],
    note: jobs === null ? "GitHub didn't answer, so its last jobs aren't known." : lastHeartbeatIso ? null : "Between jobs this can't say if it is on: nothing on it reports in by itself.",
  };

  const scObj = asRecord(map.get("command_center_scorecards"));
  const scorecards: CommandCenterScorecardsSnapshot = {
    buildProgressPct: progress?.pct ?? null,
    completedMilestones: progress?.done ?? null,
    totalMilestones: progress?.total ?? null,
    activeDepartments: asNumber(scObj?.active_departments) ?? DEFAULT_ACTIVE_DEPARTMENTS,
    departmentAuditStatus: parseAuditStatus(scObj?.department_audit_status),
    checks,
    checklistUrl: WAVE_1_CHECKLIST_URL,
    summary:
      asString(scObj?.summary) ??
      "The company checks are in the wave 1 checklist.",
  };

  return { database, runner, scorecards };
}

export async function GET() {
  const { denied } = await requireApiAdmin();
  if (denied) return denied;

  const [repoResult, dbResult] = await Promise.allSettled([readRepo(), fetchDbBackedTelemetry()]);
  const repo = repoResult.status === "fulfilled" ? repoResult.value : new Error("GitHub didn't load.");
  const dbTelemetry =
    dbResult.status === "fulfilled"
      ? dbResult.value
      : {
          database: new Error("The database check didn't load."),
          runner: new Error("The Mac Studio check didn't load."),
          scorecards: new Error("The company checks didn't load."),
        };

  const snapshot = aggregateCommandCenterSnapshot({
    repo,
    database: dbTelemetry.database,
    runner: dbTelemetry.runner,
    scorecards: dbTelemetry.scorecards,
  });

  return NextResponse.json(snapshot, { status: 200, headers: { "cache-control": "private, no-store" } });
}
