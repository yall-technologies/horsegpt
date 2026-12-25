"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, PageHeader, cx } from "@core/ui";
import { githubTime } from "@core/observability/plain-words";
import { plainStatus } from "@features/admin-studio";
import { LiveBoxes, ciTone, formatDay } from "./live-boxes";
import {
  MS_PER_SECOND,
  REFRESH_INTERVAL_MS,
  REFRESH_INTERVAL_SECONDS,
  WAVE_1_CHECKLIST_URL,
  type CommandCenterSnapshot,
} from "@core/observability/commandCenterSnapshot";

const COMMAND_CENTER_API_PATH = "/api/admin/command-center";
const COUNTDOWN_TICK_MS = MS_PER_SECOND;
const MIN_COUNTDOWN_S = 0;

function formatClock(iso: string | null): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "Not recorded"
    : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });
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
        setFetchError(`The live numbers didn't load (error ${res.status}).`);
        return;
      }
      setSnapshot((await res.json()) as CommandCenterSnapshot);
      setFetchError(null);
      setSecondsLeft(REFRESH_INTERVAL_SECONDS);
    } catch {
      setFetchError("The live numbers didn't load. Trying again by itself.");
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
  const waiting = fetchError ? "Not known" : "Loading";
  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Live numbers"
        sub="How the code, database, Mac Studio and launch list stand right now. Updates every 15 seconds."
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
            {isFetching ? "Updating now" : isLive ? "Updating every 15 seconds" : "Updates paused"}
          </Badge>
          <span className="text-[15px] font-medium text-ink" aria-live="polite">
            {isLive ? `Next update in ${secondsLeft} seconds` : "Not updating by itself"}
          </span>
          <span className="text-[14px] text-muted">
            Last update: {formatClock(snapshot?.syncedAtIso ?? null)}
          </span>
          {snapshot && <span className="text-[14px] text-muted">{githubTime(snapshot.repo.readAtIso)}</span>}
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
            {isLive ? "Pause" : "Start again"}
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
            Refresh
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
          <p className="text-[14px] font-semibold text-ink">Things to know</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[14px] text-muted">
            {snapshot.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Card>
      )}

      <LiveBoxes snapshot={snapshot} waiting={waiting} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Code changes waiting</h2>
            <p className="text-[14px] text-muted">
              Changes on GitHub that aren&rsquo;t live yet, and how their checks stand.
            </p>
          </div>
          <Badge tone="teal">{snapshot?.repo.status === "live" ? `${snapshot.repo.openPrCount} open` : snapshot ? "Not known" : waiting}</Badge>
        </div>

        {snapshot && snapshot.repo.openPrs.length < snapshot.repo.openPrCount && <p className="mt-3 text-[14px] text-muted">Showing the newest {snapshot.repo.openPrs.length}.</p>}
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
                    {pr.updatedAtIso ? ` · Updated ${formatDay(pr.updatedAtIso)}` : ""}
                  </p>
                </div>
                <Badge tone={ciTone(pr.ciStatus)}>{plainStatus(pr.ciStatus)}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-[15px] text-muted">
            {snapshot?.repo.status === "live" ? "No code changes are waiting." : "The list shows here once GitHub answers."}
          </p>
        )}
      </Card>
    </div>
  );
}
