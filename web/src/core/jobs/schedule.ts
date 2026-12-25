import { cronAuthorized } from "@/lib/barn-team";
import schedule from "../../../vercel.json";

/** The addresses the site's scheduler calls. web/vercel.json is the only list. */
const SCHEDULED: ReadonlySet<string> = new Set(schedule.crons.map((job) => job.path));

export const isScheduled = (path: string): boolean => SCHEDULED.has(path);

/** True when the scheduler itself is calling: one of its own addresses, with its key. */
export function schedulerCall(path: string, header: string | null, secret = process.env.CRON_SECRET): boolean {
  return isScheduled(path) && cronAuthorized(header, secret);
}
