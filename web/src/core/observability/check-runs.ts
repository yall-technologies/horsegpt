import { normalizeCiStatus, type CiState } from "./commandCenterSnapshot.ts";

export type CheckRun = { name?: string; status?: string; conclusion?: string | null; started_at?: string | null };

/** One word for a pull request's checks: any failure wins, then anything still running. A re-run replaces the run before it. */
export function ciFromRuns(runs: CheckRun[] | null | undefined): CiState {
  if (!runs?.length) return "unknown";
  const newest = new Map<string, CheckRun>();
  for (const run of runs) {
    const had = newest.get(run.name ?? "");
    if (!had || (run.started_at ?? "") >= (had.started_at ?? "")) newest.set(run.name ?? "", run);
  }
  const states = [...newest.values()].map((r) => normalizeCiStatus(r.status === "completed" ? r.conclusion : r.status));
  return (["failing", "pending", "unknown"] as const).find((s) => states.includes(s)) ?? "passing";
}
