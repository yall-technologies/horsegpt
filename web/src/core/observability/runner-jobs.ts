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

/** The nightly backup as a whole, whatever computer ran it: one failed part is a failed backup. */
export function backupJob(jobs: WorkflowJob[]): RunnerJob | null {
  const ran = jobs.filter((j) => j.conclusion !== "skipped");
  const atIso = ran.map((j) => j.completed_at ?? j.started_at ?? "").sort().at(-1);
  if (!atIso) return null;
  const said = ran.map((j) => normalizeCiStatus(j.status === "completed" ? j.conclusion : j.status));
  const result = (["failing", "pending", "unknown"] as const).find((s) => said.includes(s)) ?? "passing";
  return { name: "Nightly backup", result, atIso };
}

/** What the box can't tell. With a list missing, the job shown as last may not be the last. */
export function runnerNote(loaded: number, asked: number): string {
  if (loaded === 0) return "GitHub didn't answer about its jobs, so they aren't known.";
  if (loaded < asked) return "One of its job lists didn't load, so a newer job may be missing here.";
  return "Between jobs this can't say if it is on: nothing on it reports in by itself.";
}
