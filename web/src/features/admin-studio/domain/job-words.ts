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

/** Late lines first, then by name. */
export const inOrder = (rows: readonly JobWatchRow[]): JobWatchRow[] =>
  [...rows].sort((a, b) => Number(a.state === "ok") - Number(b.state === "ok") || a.label.localeCompare(b.label));
