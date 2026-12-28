import { longDate, shortDate } from "@/lib/care-dates";
import type { Job, JobAnimal } from "../domain/types";

// Words and sorting for stock jobs, shared by the jobs board and one job.
export const JOB_STATUS: Record<Job["status"], string> = { planned: "Planned", confirmed: "Confirmed", out: "Out on the job", back: "Back home", cancelled: "Cancelled" };
export const jobDates = (j: Pick<Job, "starts_on" | "ends_on">) => (j.starts_on === j.ends_on ? longDate(j.starts_on) : `${shortDate(j.starts_on)} to ${longDate(j.ends_on)}`);
export const headCounts = (rows: JobAnimal[]) => ({ on: rows.length, loaded: rows.filter((r) => r.loaded_at).length, back: rows.filter((r) => r.back_at).length });

const done = (j: Job) => j.status === "back" || j.status === "cancelled";
export function splitJobs(jobs: Job[], today: string) {
  const now = jobs.filter((j) => !done(j) && (j.status === "out" || (j.starts_on <= today && j.ends_on >= today)));
  const soon = jobs.filter((j) => !done(j) && !now.includes(j) && j.starts_on > today).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const past = jobs.filter((j) => !now.includes(j) && !soon.includes(j)).sort((a, b) => b.starts_on.localeCompare(a.starts_on));
  return { now, soon, past };
}
export type Clash = { stockId: string; first: Job; second: Job };
/** Animals booked on two jobs still ahead or under way whose days overlap. */
export function clashes(jobs: Job[], rows: JobAnimal[], today: string): Clash[] {
  const open = new Map(jobs.filter((j) => !done(j) && (j.status === "out" || j.ends_on >= today)).map((j) => [j.id, j]));
  const by = new Map<string, Job[]>();
  for (const r of rows) { const j = open.get(r.job_id); if (j) by.set(r.stock_id, [...(by.get(r.stock_id) ?? []), j]); }
  return [...by].flatMap(([stockId, list]) => list.flatMap((first, i) => list.slice(i + 1).filter((second) => first.starts_on <= second.ends_on && second.starts_on <= first.ends_on).map((second) => ({ stockId, first, second }))));
}
