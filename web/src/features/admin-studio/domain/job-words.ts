export type JobWatchRow = {
  id: string; job_name: string; schedule: string; state: "ok" | "late" | "off" | "gone";
  last_ok: string | null; last_failed: string | null; due_by: string | null; checked_at: string;
};

const MINUTE_MS = 60_000;
/** The watch runs every 5 minutes. Three missed rounds means the watch itself has stopped. */
const WATCH_SILENT_MINUTES = 15;

/** "horsegpt-care-tick" reads as "Care tick". */
export function jobName(raw: string): string {
  const words = raw.replace(/^horsegpt[-_]/, "").replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function jobProblem(row: JobWatchRow): string {
  if (row.state === "off") return "It was switched off.";
  if (row.state === "gone") return "It is no longer on the timer.";
  const failedLast = row.last_failed && (!row.last_ok || row.last_failed > row.last_ok);
  return failedLast ? "It runs, but it fails each time." : "It hasn't run when it should have.";
}

export type WatchState = "none" | "silent" | "stopped" | "fine";

/** What the watch says as a whole. A watch that went quiet is a problem even when every line still says fine. */
export function watchState(rows: readonly JobWatchRow[], nowMs: number): WatchState {
  if (rows.length === 0) return "none";
  const newest = Math.max(...rows.map((r) => Date.parse(r.checked_at)));
  if (nowMs - newest > WATCH_SILENT_MINUTES * MINUTE_MS) return "silent";
  return rows.some((r) => r.state !== "ok") ? "stopped" : "fine";
}
