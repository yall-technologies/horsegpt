"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, PageHeader, cx } from "@core/ui";
import {
  DEFAULT_ACTIVE_DEPARTMENTS,
  MS_PER_SECOND,
  REFRESH_INTERVAL_MS,
  REFRESH_INTERVAL_SECONDS,
  WAVE_1_CHECKLIST_URL,
  type AuditReadinessStatus,
  type CiState,
  type CommandCenterSnapshot,
  type DatabaseHealthStatus,
  type RunnerHeartbeatStatus,
} from "@core/observability/commandCenterSnapshot";

const COMMAND_CENTER_API_PATH = "/api/admin/command-center";
const COUNTDOWN_TICK_MS = MS_PER_SECOND;
const MIN_COUNTDOWN_S = 0;

function runnerTone(s: RunnerHeartbeatStatus): "ok" | "warn" | "danger" {
  return s === "online" ? "ok" : s === "stale" ? "warn" : "danger";
}
function dbTone(s: DatabaseHealthStatus): "ok" | "warn" | "danger" {
  return s === "healthy" ? "ok" : s === "degraded" ? "warn" : "danger";
}
function ciTone(s: CiState): "ok" | "warn" | "danger" | "neutral" {
  if (s === "passing") return "ok";
  if (s === "pending") return "warn";
  return s === "failing" ? "danger" : "neutral";
}
function auditTone(s: AuditReadinessStatus): "ok" | "warn" | "neutral" {
  return s === "passing" ? "ok" : s === "attention" ? "warn" : "neutral";
}
function formatClock(iso: string | null): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "Not recorded"
    : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
}
function formatAge(ageSeconds: number | null): string {
  return ageSeconds === null ? "No heartbeat received" : `${ageSeconds.toLocaleString("en-US")}s ago`;
}

export function RealTimeCommandCenter() {
  const [snapshot, setSnapshot] = useState<CommandCenterSnapshot | null>(null);
  const [isLive, setIsLive] = useState<boolean>(true);
  const [isFetching, setIsFetching] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(REFRESH_INTERVAL_SECONDS);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadSnapshot = useCallback(async () => {
    setIsFetching(true);
    try {
      const res = await fetch(COMMAND_CENTER_API_PATH, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) {
        setFetchError(`Telemetry request returned HTTP ${res.status}.`);
        return;
      }
      setSnapshot((await res.json()) as CommandCenterSnapshot);
      setFetchError(null);
      setSecondsLeft(REFRESH_INTERVAL_SECONDS);
    } catch {
      setFetchError("Unable to reach Command Center API. Will retry automatically.");
    } finally {
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => void loadSnapshot(), 0);
    return () => clearTimeout(id);
  }, [loadSnapshot]);

  useEffect(() => {
    if (!isLive) return undefined;
    const pollTimer = setInterval(() => void loadSnapshot(), REFRESH_INTERVAL_MS);
    const countdownTimer = setInterval(() => {
      setSecondsLeft((prev) => (prev > MIN_COUNTDOWN_S ? prev - 1 : REFRESH_INTERVAL_SECONDS));
    }, COUNTDOWN_TICK_MS);
    return () => {
      clearInterval(pollTimer);
      clearInterval(countdownTimer);
    };
  }, [isLive, loadSnapshot]);

  const checklistUrl = snapshot?.scorecards.checklistUrl ?? WAVE_1_CHECKLIST_URL;
  const migCount = snapshot?.database.migrationCount;
  const dbLatency = snapshot?.database.latencyMs;
  const buildPct = snapshot?.scorecards.buildProgressPct;

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Founder Command Center"
        sub="Live 15-second mission control across GitHub main, Supabase migrations, Mac Studio runner, and SaaS readiness."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={checklistUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-[#F2C14E] bg-[#F2C14E] px-4 text-[15px] font-semibold text-ink no-underline transition-colors hover:brightness-95"
            >
              HorseGPT wave 1 checklist
            </a>
            <Link
              href="/admin"
              className="inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-ink no-underline transition-colors hover:bg-soft"
            >
              Admin overview
            </Link>
          </div>
        }
      />

      <Card tone="cream" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={isLive ? "teal" : "neutral"}>
            <span
              aria-hidden="true"
              className={cx(
                "inline-block h-2.5 w-2.5 rounded-full",
                isLive ? "animate-pulse bg-[#0B6E66]" : "bg-muted",
              )}
            />
            {isFetching ? "Syncing..." : isLive ? "Live 15s polling" : "Live polling paused"}
          </Badge>
          <span className="text-[15px] font-medium text-ink" aria-live="polite">
            {isLive ? `Next refresh in ${secondsLeft}s...` : "Auto-refresh paused"}
          </span>
          <span className="text-[14px] text-muted">
            Last synced: {formatClock(snapshot?.syncedAtIso ?? null)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-pressed={isLive}
            onClick={() =>
              setIsLive((prev) => {
                const next = !prev;
                if (next) setSecondsLeft(REFRESH_INTERVAL_SECONDS);
                return next;
              })
            }
          >
            {isLive ? "Pause live" : "Resume live"}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={isFetching}
            onClick={() => {
              setSecondsLeft(REFRESH_INTERVAL_SECONDS);
              void loadSnapshot();
            }}
          >
            Refresh Now
          </Button>
        </div>
      </Card>

      {fetchError && (
        <Card className="border-error-line bg-error-soft">
          <p className="text-[15px] font-semibold text-error">{fetchError}</p>
        </Card>
      )}

      {snapshot && snapshot.warnings.length > 0 && (
        <Card tone="cream" className="border-[#F2C14E]">
          <p className="text-[14px] font-semibold text-ink">Telemetry notices</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] text-muted">
            {snapshot.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-muted">Main Branch HEAD</h2>
            <Badge tone={snapshot?.repo.status === "live" ? "ok" : "warn"}>
              {snapshot?.repo.status ?? "loading"}
            </Badge>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-[#0B6E66]">
            {snapshot?.repo.latestCommitSha ?? "No SHA"}
          </p>
          <p className="mt-1 text-[14px] text-ink">
            {snapshot?.repo.latestCommitMessage ?? snapshot?.repo.note ?? "Awaiting repository sync."}
          </p>
          <p className="mt-2 text-[13px] text-muted">
            Commit time: {formatClock(snapshot?.repo.latestCommitAtIso ?? null)}
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-muted">DB Migrations &amp; Latency</h2>
            <Badge tone={snapshot ? dbTone(snapshot.database.status) : "neutral"}>
              {snapshot?.database.status ?? "loading"}
            </Badge>
          </div>
          <p className="mt-2 text-2xl font-bold text-ink">
            {migCount !== null && migCount !== undefined ? `${migCount.toLocaleString("en-US")} applied` : "Live ping"}
          </p>
          <p className="mt-1 text-[15px] font-semibold text-[#0B6E66]">
            {dbLatency !== null && dbLatency !== undefined ? `${dbLatency} ms round-trip` : "Latency pending"}
          </p>
          {snapshot?.database.note && <p className="mt-2 text-[13px] text-muted">{snapshot.database.note}</p>}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-muted">Mac Studio Runner</h2>
            <Badge tone={snapshot ? runnerTone(snapshot.runner.status) : "neutral"}>
              {snapshot?.runner.status ?? "loading"}
            </Badge>
          </div>
          <p className="mt-2 text-xl font-bold text-ink">{snapshot?.runner.host ?? "Andys-Mac-Studio"}</p>
          <p className="mt-1 text-[14px] text-muted">Daemon: {snapshot?.runner.version ?? "Checking..."}</p>
          <p className="mt-2 text-[13px] text-ink">Heartbeat: {formatAge(snapshot?.runner.ageSeconds ?? null)}</p>
          {snapshot?.runner.note && <p className="mt-1 text-[13px] text-muted">{snapshot.runner.note}</p>}
        </Card>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-muted">SaaS Readiness Audit</h2>
            <Badge tone={snapshot ? auditTone(snapshot.scorecards.departmentAuditStatus) : "neutral"}>
              {snapshot?.scorecards.departmentAuditStatus ?? "loading"}
            </Badge>
          </div>
          <p className="mt-2 text-2xl font-bold text-ink">
            {buildPct !== null && buildPct !== undefined
              ? `${buildPct}%`
              : `${snapshot?.scorecards.activeDepartments ?? DEFAULT_ACTIVE_DEPARTMENTS} Depts`}
          </p>
          <p className="mt-1 text-[14px] text-muted">
            {snapshot?.scorecards.summary ?? "Loading department scorecard summary..."}
          </p>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Active Merge Train Pull Requests</h2>
            <p className="text-[14px] text-muted">
              Open pull requests on {snapshot?.repo.owner ?? "yall-technologies"}/
              {snapshot?.repo.name ?? "horsegpt"} with live CI status.
            </p>
          </div>
          <Badge tone="teal">{snapshot?.repo.openPrCount ?? 0} open</Badge>
        </div>

        {snapshot && snapshot.repo.openPrs.length > 0 ? (
          <ul className="mt-3 divide-y divide-line">
            {snapshot.repo.openPrs.map((pr) => (
              <li key={pr.number} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <a
                    href={pr.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[15px] font-semibold text-[#0B6E66] underline-offset-2 hover:underline"
                  >
                    #{pr.number} {pr.title}
                  </a>
                  <p className="mt-0.5 text-[13px] text-muted">
                    Branch: <span className="font-mono">{pr.branch}</span>
                    {pr.draft ? " · Draft" : ""}
                    {pr.updatedAtIso ? ` · Updated ${formatClock(pr.updatedAtIso)}` : ""}
                  </p>
                </div>
                <Badge tone={ciTone(pr.ciStatus)}>CI: {pr.ciStatus}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-[15px] text-muted">
            {snapshot?.repo.status === "unconfigured"
              ? snapshot.repo.note
              : "No open pull requests on main right now."}
          </p>
        )}
      </Card>
    </div>
  );
}
