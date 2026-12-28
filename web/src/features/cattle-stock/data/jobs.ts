import "server-only";
import { db, type Loaded } from "@core/data/db";
import { addDays } from "@/lib/care-dates";
import { READ } from "../config/limits";
import { isUuid } from "../domain/form";
import type { Job, JobAnimal, JobBill, Use } from "../domain/types";
import { readRows } from "./call";

const JOB = "id,owner_id,barn_id,event_id,name,place,starts_on,ends_on,used_for,head_wanted,contact,notes,status";
export const allJobs = () => readRows<Job>("stock_jobs", (sb, a, b) => sb.from("stock_jobs").select(JOB).order("starts_on", { ascending: false }).order("id").range(a, b));
export const jobAnimals = () => readRows<JobAnimal>("stock_job_animals", (sb, a, b) => sb.from("stock_job_animals").select("job_id,stock_id,loaded_at,back_at").order("id").range(a, b));
export async function jobFile(job: string): Promise<{ job: Job | null; failed: boolean; animals: JobAnimal[]; bill: JobBill | null; use: Use[] }> {
  const none = { job: null, failed: false, animals: [], bill: null, use: [] };
  if (!isUuid(job)) return none;
  const [j, animals, bill, use] = await Promise.all([
    readRows<Job>("stock_jobs", (sb, a, b) => sb.from("stock_jobs").select(JOB).eq("id", job).range(a, b), 1),
    readRows<JobAnimal>("stock_job_animals", (sb, a, b) => sb.from("stock_job_animals").select("job_id,stock_id,loaded_at,back_at").eq("job_id", job).order("id").range(a, b)),
    readRows<JobBill>("stock_job_bills", (sb, a, b) => sb.from("stock_job_bills").select("job_id,per_head_cents,per_run_cents,flat_cents,paid_on").eq("job_id", job).range(a, b), 1),
    readRows<Use>("stock_use_log", (sb, a, b) => sb.from("stock_use_log").select("id,stock_id,used_on,runs,what,notes,event_id,event_name,herd_id").eq("job_id", job).order("used_on", { ascending: false }).order("id").range(a, b)),
  ]);
  return { job: j.rows[0] ?? null, failed: j.failed || animals.failed || bill.failed || use.failed, animals: animals.rows, bill: bill.rows[0] ?? null, use: use.rows };
}
export type NearEvent = { id: string; name: string; starts_on: string; city: string | null; state: string | null };
/** Events near today that a log or a job can be tied to: the ones on HorseGPT. */
export async function nearEvents(today: string, days: number): Promise<Loaded<NearEvent>> {
  const { userId } = await db();
  if (!userId) return { rows: [], failed: false };
  return readRows<NearEvent>("events", (sb, a, b) => sb.from("events").select("id,name,starts_on,city,state").eq("status", "published").gte("starts_on", addDays(today, -days)).lte("starts_on", addDays(today, days)).order("starts_on").order("id").range(a, b), READ.lines);
}
