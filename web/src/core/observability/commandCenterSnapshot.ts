export const REFRESH_INTERVAL_MS = 15_000;
export const REFRESH_INTERVAL_SECONDS = 15;
export const HEARTBEAT_ONLINE_MAX_AGE_S = 120;
export const HEARTBEAT_STALE_MAX_AGE_S = 600;
export const MS_PER_SECOND = 1_000;
export const DEFAULT_ACTIVE_DEPARTMENTS = 15;
export const WAVE_1_CHECKLIST_URL =
  "https://docs.google.com/spreadsheets/d/1eT0clrDKSzz733vIWiwTCdvKmu-yGj2ks0GfZC47lUU/edit";

export type RunnerHeartbeatStatus = "online" | "stale" | "offline";
export type CiState = "passing" | "pending" | "failing" | "unknown";
export type RepoSourceStatus = "live" | "unconfigured" | "degraded";
export type DatabaseHealthStatus = "healthy" | "degraded" | "unavailable";
export type AuditReadinessStatus = "passing" | "attention" | "unknown";

export type CommandCenterPrItem = {
  number: number;
  title: string;
  branch: string;
  url: string;
  ciStatus: CiState;
  updatedAtIso: string | null;
  draft: boolean;
};

export type CommandCenterRepoSnapshot = {
  status: RepoSourceStatus;
  /** When GitHub gave these numbers. */
  readAtIso: string | null;
  owner: string;
  name: string;
  defaultBranch: string;
  latestCommitSha: string | null;
  latestCommitMessage: string | null;
  latestCommitAtIso: string | null;
  /** The code this very site was built from, when it runs on Vercel. */
  siteCommitSha: string | null;
  /** How Vercel's build of the newest code stands. */
  siteBuild: CiState;
  siteBuildAtIso: string | null;
  openPrCount: number;
  openPrs: CommandCenterPrItem[];
  note: string | null;
};

/** The change files in the code, and GitHub's last check that code, site and database match. */
export type DatabaseChanges = { count: number | null; compared: CiState; comparedAtIso: string | null };
export const CHANGES_NOT_KNOWN: DatabaseChanges = { count: null, compared: "unknown", comparedAtIso: null };

export type CommandCenterDatabaseSnapshot = {
  status: DatabaseHealthStatus;
  /** Change files in the code. Live can be one ahead between a database release and its merge. */
  migrationCount: number | null;
  changes: DatabaseChanges;
  latencyMs: number | null;
  backup: RunnerJob | null;
  note: string | null;
};

/** One job, on the Mac Studio or on GitHub's own computers, as GitHub recorded it. */
export type RunnerJob = { name: string; result: CiState; atIso: string };

export type CommandCenterRunnerSnapshot = {
  status: RunnerHeartbeatStatus;
  host: string;
  version: string | null;
  lastHeartbeatIso: string | null;
  ageSeconds: number | null;
  jobs: RunnerJob[];
  note: string | null;
};

export type CommandCenterScorecardsSnapshot = {
  buildProgressPct: number | null;
  completedMilestones: number | null;
  totalMilestones: number | null;
  activeDepartments: number;
  departmentAuditStatus: AuditReadinessStatus;
  /** Launch checks proven across the whole app, from the list the gate itself uses. */
  checks: { proven: number; total: number } | null;
  checklistUrl: string;
  summary: string;
};

export type CommandCenterSnapshot = {
  syncedAtIso: string;
  refreshIntervalMs: number;
  repo: CommandCenterRepoSnapshot;
  database: CommandCenterDatabaseSnapshot;
  runner: CommandCenterRunnerSnapshot;
  scorecards: CommandCenterScorecardsSnapshot;
  warnings: string[];
};

export type HeartbeatEvaluation = {
  status: RunnerHeartbeatStatus;
  ageSeconds: number | null;
};

export type SnapshotAggregateInput = {
  repo?: CommandCenterRepoSnapshot | Error | null;
  database?: CommandCenterDatabaseSnapshot | Error | null;
  runner?: CommandCenterRunnerSnapshot | Error | null;
  scorecards?: CommandCenterScorecardsSnapshot | Error | null;
  warnings?: string[];
};

const PASSING_CI_STATES = new Set([
  "success",
  "passed",
  "passing",
  "green",
  "neutral",
  "skipped",
]);

const PENDING_CI_STATES = new Set([
  "pending",
  "queued",
  "in_progress",
  "running",
  "requested",
  "waiting",
  "expected",
]);

const FAILING_CI_STATES = new Set([
  "failure",
  "failed",
  "failing",
  "error",
  "timed_out",
  "cancelled",
  "action_required",
  "startup_failure",
  "stale",
]);

export function evaluateHeartbeatStatus(
  lastHeartbeatIso: string | null | undefined,
  nowMs: number = Date.now(),
): HeartbeatEvaluation {
  if (!lastHeartbeatIso || typeof lastHeartbeatIso !== "string") {
    return { status: "offline", ageSeconds: null };
  }
  const parsedMs = Date.parse(lastHeartbeatIso);
  if (!Number.isFinite(parsedMs) || !Number.isFinite(nowMs)) {
    return { status: "offline", ageSeconds: null };
  }
  const rawAgeSeconds = Math.floor((nowMs - parsedMs) / MS_PER_SECOND);
  const ageSeconds = rawAgeSeconds < 0 ? 0 : rawAgeSeconds;
  if (ageSeconds <= HEARTBEAT_ONLINE_MAX_AGE_S) {
    return { status: "online", ageSeconds };
  }
  if (ageSeconds <= HEARTBEAT_STALE_MAX_AGE_S) {
    return { status: "stale", ageSeconds };
  }
  return { status: "offline", ageSeconds };
}

export function normalizeCiStatus(raw: string | null | undefined): CiState {
  if (!raw || typeof raw !== "string") return "unknown";
  const normalized = raw.trim().toLowerCase();
  if (PASSING_CI_STATES.has(normalized)) return "passing";
  if (PENDING_CI_STATES.has(normalized)) return "pending";
  if (FAILING_CI_STATES.has(normalized)) return "failing";
  return "unknown";
}

export function defaultRepoSnapshot(note: string): CommandCenterRepoSnapshot {
  return {
    status: "degraded",
    readAtIso: null,
    owner: "yall-technologies",
    name: "horsegpt",
    defaultBranch: "main",
    latestCommitSha: null,
    latestCommitMessage: null,
    latestCommitAtIso: null,
    siteCommitSha: null,
    siteBuild: "unknown",
    siteBuildAtIso: null,
    openPrCount: 0,
    openPrs: [],
    note,
  };
}

function defaultDatabaseSnapshot(note: string): CommandCenterDatabaseSnapshot {
  return {
    status: "unavailable",
    migrationCount: null,
    changes: CHANGES_NOT_KNOWN,
    latencyMs: null,
    backup: null,
    note,
  };
}

function defaultRunnerSnapshot(note: string): CommandCenterRunnerSnapshot {
  return {
    status: "offline",
    host: "Andys-Mac-Studio",
    version: null,
    lastHeartbeatIso: null,
    ageSeconds: null,
    jobs: [],
    note,
  };
}

function defaultScorecardsSnapshot(): CommandCenterScorecardsSnapshot {
  return {
    buildProgressPct: null,
    completedMilestones: null,
    totalMilestones: null,
    activeDepartments: DEFAULT_ACTIVE_DEPARTMENTS,
    departmentAuditStatus: "unknown",
    checks: null,
    checklistUrl: WAVE_1_CHECKLIST_URL,
    summary: "The company checks are in the wave 1 checklist.",
  };
}

export function aggregateCommandCenterSnapshot(
  input: SnapshotAggregateInput,
  nowIso: string = new Date().toISOString(),
): CommandCenterSnapshot {
  const warnings: string[] = [...(input.warnings ?? [])];

  let repo: CommandCenterRepoSnapshot;
  if (!input.repo || input.repo instanceof Error) {
    const note = input.repo instanceof Error ? input.repo.message : "GitHub didn't load.";
    warnings.push(note);
    repo = defaultRepoSnapshot(note);
  } else {
    repo = input.repo;
  }

  let database: CommandCenterDatabaseSnapshot;
  if (!input.database || input.database instanceof Error) {
    const note = input.database instanceof Error ? input.database.message : "The database check didn't load.";
    warnings.push(note);
    database = defaultDatabaseSnapshot(note);
  } else {
    database = input.database;
  }

  let runner: CommandCenterRunnerSnapshot;
  if (!input.runner || input.runner instanceof Error) {
    const note = input.runner instanceof Error ? input.runner.message : "The Mac Studio check didn't load.";
    warnings.push(note);
    runner = defaultRunnerSnapshot(note);
  } else {
    runner = input.runner;
  }

  let scorecards: CommandCenterScorecardsSnapshot;
  if (!input.scorecards || input.scorecards instanceof Error) {
    const note = input.scorecards instanceof Error ? input.scorecards.message : "The company checks didn't load.";
    warnings.push(note);
    scorecards = defaultScorecardsSnapshot();
  } else {
    scorecards = input.scorecards;
  }

  return {
    syncedAtIso: nowIso,
    refreshIntervalMs: REFRESH_INTERVAL_MS,
    repo,
    database,
    runner,
    scorecards,
    warnings,
  };
}
