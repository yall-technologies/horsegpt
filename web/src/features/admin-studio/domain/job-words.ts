export type JobWatchRow = { id: string; job_name: string; label: string; state: "ok" | "late"; waiting_since: string | null; checked_at: string };

const MINUTE_MS = 60_000;
/** The slower of the two checks runs every hour, so a longer silence means both have stopped. */
const WATCH_SILENT_MINUTES = 75;

export type WatchState = "none" | "silent" | "stopped" | "fine";

/** What the watch says as a whole. A watch that went quiet is a problem even when every line still says fine. */
export function watchState(rows: readonly JobWatchRow[], nowMs: number): WatchState {
  if (rows.length === 0) return "none";
  const newest = Math.max(...rows.map((r) => Date.parse(r.checked_at)));
  if (nowMs - newest > WATCH_SILENT_MINUTES * MINUTE_MS) return "silent";
  return rows.some((r) => r.state === "late") ? "stopped" : "fine";
}

/** A failed job's saved key is "node-<table>-<record id>-<number>"; people read what it was about. */
export function failedJobName(key: string): string {
  const table = /^node-(.+?)-[0-9a-f]{8}-[0-9a-f-]+$/i.exec(key)?.[1];
  return table ? `Record update: ${table.replaceAll("_", " ")}` : key.replaceAll("_", " ");
}

const DOUBLE = /duplicate key value/i;
/** What went wrong in plain words; the computer's own words stay one tap away. */
export const failedJobReason = (error: string | null): string =>
  !error ? "No reason was saved" : DOUBLE.test(error) ? "This record was already there, so it could not be added again." : "The update stopped with an error.";

const JOB_STATUS: Record<string, string> = { open: "Not fixed yet", replayed: "Run again", dismissed: "Closed" };
export const jobStatus = (status: string): string => JOB_STATUS[status] ?? status.replaceAll("_", " ");

/** Late lines first, then by name. */
export const inOrder = (rows: readonly JobWatchRow[]): JobWatchRow[] =>
  [...rows].sort((a, b) => Number(a.state === "ok") - Number(b.state === "ok") || a.label.localeCompare(b.label));
