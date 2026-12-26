import { normalizeCiStatus, type RunnerJob } from "./commandCenterSnapshot.ts";

export type WorkflowJob = { name?: string; status?: string; conclusion?: string | null; completed_at?: string | null; started_at?: string | null; runner_name?: string | null };

const OURS = /^mac-studio/;
const NAMES: [RegExp, string][] = [
  [/Drive sync/, "Second copy of the backup, to Drive"], [/backup$/, "Database backup"],
  [/^pull$/, "Results sites that refuse cloud computers"],
  [/^guard and plan/, "Database change, plan"], [/^dry run, apply/, "Database change, trial then live"],
];

/** The jobs that really ran on the Mac Studio, newest first. A job GitHub skipped never reached the Mac, so it says nothing. */
export function macJobs(jobs: WorkflowJob[]): RunnerJob[] {
  return jobs.flatMap((j) => {
    const atIso = j.completed_at ?? j.started_at;
    if (!atIso || !OURS.test(j.runner_name ?? "")) return [];
    const name = NAMES.find(([re]) => re.test(j.name ?? ""))?.[1] ?? j.name ?? "A job";
    return [{ name, result: normalizeCiStatus(j.status === "completed" ? j.conclusion : j.status), atIso }];
  }).sort((a, b) => b.atIso.localeCompare(a.atIso));
}

/** What the box can't tell. With a list missing, the job shown as last may not be the last. */
export function runnerNote(loaded: number, asked: number): string {
  if (loaded === 0) return "GitHub didn't answer about its jobs, so they aren't known.";
  if (loaded < asked) return "One of its job lists didn't load, so a newer job may be missing here.";
  return "Between jobs this can't say if it is on: nothing on it reports in by itself.";
}
