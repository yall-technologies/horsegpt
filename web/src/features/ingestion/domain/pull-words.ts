export type PullRow = {
  slug: string; name: string; enabled: boolean; has_loader: boolean; last_status: string | null;
  last_finished_at: string | null; next_pull_at: string | null; open_alerts: string;
};
export type PullState = "off" | "never" | "alert" | "late" | "fine";

export const PULL_WORDS: Record<PullState, string> = {
  off: "Off", never: "Never loaded", alert: "Needs a look", late: "Overdue", fine: "Up to date",
};
const ORDER: readonly PullState[] = ["alert", "late", "fine", "never", "off"];

/** Where one source stands. A source that never loaded says so, even when its switch is on. */
export function pullState(r: PullRow, nowMs: number): PullState {
  if (!r.enabled) return "off";
  if (!r.last_finished_at) return "never";
  if (r.open_alerts || r.last_status !== "ok") return "alert";
  return r.next_pull_at && Date.parse(r.next_pull_at) < nowMs ? "late" : "fine";
}

/** Sources with something to look at first, then by name. */
export const inPullOrder = (rows: readonly PullRow[], nowMs: number): { row: PullRow; state: PullState }[] =>
  rows.map((row) => ({ row, state: pullState(row, nowMs) }))
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.row.name.localeCompare(b.row.name));

export function pullSummary(rows: readonly PullRow[], nowMs: number): { loaded: number; total: number; overdue: number; newest: string | null } {
  const done = rows.map((r) => r.last_finished_at).filter((d): d is string => d !== null).sort((a, b) => Date.parse(b) - Date.parse(a));
  const overdue = rows.filter((r) => r.enabled && r.last_finished_at && r.next_pull_at && Date.parse(r.next_pull_at) < nowMs).length;
  return { loaded: done.length, total: rows.length, overdue, newest: done[0] ?? null };
}
