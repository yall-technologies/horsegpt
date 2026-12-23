import { NextResponse } from "next/server";
import { requireApiAdmin } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";
import {
  DEFAULT_ACTIVE_DEPARTMENTS,
  WAVE_1_CHECKLIST_URL,
  aggregateCommandCenterSnapshot,
  evaluateHeartbeatStatus,
  normalizeCiStatus,
  type AuditReadinessStatus,
  type CommandCenterDatabaseSnapshot,
  type CommandCenterPrItem,
  type CommandCenterRepoSnapshot,
  type CommandCenterRunnerSnapshot,
  type CommandCenterScorecardsSnapshot,
} from "@core/observability/commandCenterSnapshot";

export const dynamic = "force-dynamic";

const DEFAULT_REPO_SLUG = "yall-technologies/horsegpt";
const DEFAULT_BRANCH = "main";
const GITHUB_API_BASE = "https://api.github.com";
const FETCH_TIMEOUT_MS = 5_000;
const SHORT_SHA_LENGTH = 7;
const MAX_OPEN_PRS = 6;
const MAX_COMMIT_MSG_LENGTH = 120;
const DEFAULT_RUNNER_HOST = "Andys-Mac-Studio";
const DEFAULT_RUNNER_VERSION = "v3-launchd-prepush-gate";
const MIN_PCT = 0;
const MAX_PCT = 100;

type GithubCommitResponse = {
  sha?: string;
  commit?: { message?: string; committer?: { date?: string }; author?: { date?: string } };
};
type GithubPrResponse = {
  number?: number;
  title?: string;
  html_url?: string;
  draft?: boolean;
  updated_at?: string;
  head?: { ref?: string; sha?: string };
};
type GithubStatusResponse = { state?: string };
type SettingRecord = { key: string; value: unknown };

function parseRepoSlug(): { owner: string; name: string } {
  const parts = (process.env.HORSEGPT_GITHUB_REPO ?? DEFAULT_REPO_SLUG).trim().split("/");
  return { owner: parts[0]?.trim() || "yall-technologies", name: parts[1]?.trim() || "horsegpt" };
}

function firstLine(text: string | undefined): string | null {
  const line = text?.split("\n")[0]?.trim() ?? "";
  if (!line) return null;
  return line.length > MAX_COMMIT_MSG_LENGTH ? `${line.slice(0, MAX_COMMIT_MSG_LENGTH)}...` : line;
}

async function githubJson<T>(path: string, token: string): Promise<T | null> {
  const res = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "horsegpt-command-center",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  return res.ok ? ((await res.json()) as T) : null;
}

async function fetchRepoSnapshot(): Promise<CommandCenterRepoSnapshot> {
  const { owner, name } = parseRepoSlug();
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return {
      status: "unconfigured",
      owner,
      name,
      defaultBranch: DEFAULT_BRANCH,
      latestCommitSha: null,
      latestCommitMessage: null,
      latestCommitAtIso: null,
      openPrCount: 0,
      openPrs: [],
      note: "GITHUB_TOKEN is not configured; set it in server env for live GitHub commits and PR CI.",
    };
  }

  const [commit, prs] = await Promise.all([
    githubJson<GithubCommitResponse>(`/repos/${owner}/${name}/commits/${DEFAULT_BRANCH}`, token),
    githubJson<GithubPrResponse[]>(`/repos/${owner}/${name}/pulls?state=open&per_page=${MAX_OPEN_PRS}`, token),
  ]);

  if (!commit && !prs) {
    return {
      status: "degraded",
      owner,
      name,
      defaultBranch: DEFAULT_BRANCH,
      latestCommitSha: null,
      latestCommitMessage: null,
      latestCommitAtIso: null,
      openPrCount: 0,
      openPrs: [],
      note: "GitHub API request did not complete; will retry on the next 15s tick.",
    };
  }

  const prList = Array.isArray(prs) ? prs.slice(0, MAX_OPEN_PRS) : [];
  const openPrs: CommandCenterPrItem[] = await Promise.all(
    prList.map(async (pr) => {
      const sha = pr.head?.sha;
      const status = sha
        ? await githubJson<GithubStatusResponse>(`/repos/${owner}/${name}/commits/${sha}/status`, token)
        : null;
      return {
        number: typeof pr.number === "number" ? pr.number : 0,
        title: typeof pr.title === "string" ? pr.title : "Untitled pull request",
        branch: pr.head?.ref ?? "unknown",
        url: typeof pr.html_url === "string" ? pr.html_url : `https://github.com/${owner}/${name}/pulls`,
        ciStatus: normalizeCiStatus(status?.state),
        updatedAtIso: typeof pr.updated_at === "string" ? pr.updated_at : null,
        draft: Boolean(pr.draft),
      };
    }),
  );

  return {
    status: "live",
    owner,
    name,
    defaultBranch: DEFAULT_BRANCH,
    latestCommitSha: typeof commit?.sha === "string" ? commit.sha.slice(0, SHORT_SHA_LENGTH) : null,
    latestCommitMessage: firstLine(commit?.commit?.message),
    latestCommitAtIso: commit?.commit?.committer?.date ?? commit?.commit?.author?.date ?? null,
    openPrCount: openPrs.length,
    openPrs,
    note: null,
  };
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}
function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}
function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function clampPct(v: number | null): number | null {
  return v === null ? null : Math.max(MIN_PCT, Math.min(MAX_PCT, Math.round(v)));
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
    .in("key", ["db_migration_count", "mac_studio_runner_heartbeat", "command_center_scorecards"]);
  const latencyMs = Math.max(0, Math.round(performance.now() - startMs));

  const map = new Map<string, unknown>();
  if (Array.isArray(rows)) {
    for (const row of rows as SettingRecord[]) map.set(row.key, row.value);
  }

  let migrationCount = asNumber(map.get("db_migration_count"));
  if (migrationCount === null && !pingError) {
    const mig = await sb.from("schema_migrations").select("version", { count: "exact", head: true });
    if (!mig.error && typeof mig.count === "number") migrationCount = mig.count;
  }

  const database: CommandCenterDatabaseSnapshot = pingError
    ? { status: "degraded", migrationCount, latencyMs, note: "Supabase health query returned an error." }
    : {
        status: "healthy",
        migrationCount,
        latencyMs,
        note: migrationCount === null ? "DB healthy; migration counter not published to system_settings." : null,
      };

  const hbObj = asRecord(map.get("mac_studio_runner_heartbeat"));
  const lastHeartbeatIso = asString(hbObj?.last_heartbeat_iso) ?? asString(process.env.MAC_STUDIO_HEARTBEAT_ISO);
  const hbEval = evaluateHeartbeatStatus(lastHeartbeatIso);
  const runner: CommandCenterRunnerSnapshot = {
    status: hbEval.status,
    host: asString(hbObj?.host) ?? asString(process.env.MAC_STUDIO_HOST) ?? DEFAULT_RUNNER_HOST,
    version: asString(hbObj?.version) ?? asString(process.env.MAC_STUDIO_VERSION) ?? DEFAULT_RUNNER_VERSION,
    lastHeartbeatIso,
    ageSeconds: hbEval.ageSeconds,
    note: lastHeartbeatIso ? null : "No runner heartbeat recorded yet; publish mac_studio_runner_heartbeat.",
  };

  const scObj = asRecord(map.get("command_center_scorecards"));
  const scorecards: CommandCenterScorecardsSnapshot = {
    buildProgressPct: clampPct(asNumber(scObj?.build_progress_pct)),
    completedMilestones: asNumber(scObj?.completed_milestones),
    totalMilestones: asNumber(scObj?.total_milestones),
    activeDepartments: asNumber(scObj?.active_departments) ?? DEFAULT_ACTIVE_DEPARTMENTS,
    departmentAuditStatus: parseAuditStatus(scObj?.department_audit_status),
    checklistUrl: WAVE_1_CHECKLIST_URL,
    summary:
      asString(scObj?.summary) ??
      "Dynamic multi-department SaaS audit enforced in CI; open Wave 1 checklist for live sheet rows.",
  };

  return { database, runner, scorecards };
}

export async function GET() {
  const { denied } = await requireApiAdmin();
  if (denied) return denied;

  const [repoResult, dbResult] = await Promise.allSettled([fetchRepoSnapshot(), fetchDbBackedTelemetry()]);
  const repo = repoResult.status === "fulfilled" ? repoResult.value : new Error("Repository status fetch failed.");
  const dbTelemetry =
    dbResult.status === "fulfilled"
      ? dbResult.value
      : {
          database: new Error("Database health check failed."),
          runner: new Error("Runner heartbeat lookup failed."),
          scorecards: new Error("Scorecards lookup failed."),
        };

  const snapshot = aggregateCommandCenterSnapshot({
    repo,
    database: dbTelemetry.database,
    runner: dbTelemetry.runner,
    scorecards: dbTelemetry.scorecards,
  });

  return NextResponse.json(snapshot, { status: 200, headers: { "cache-control": "private, no-store" } });
}
