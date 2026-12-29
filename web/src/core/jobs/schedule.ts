import { cronAuthorized } from "@/lib/barn-team";

/** Every address the site's scheduler may call. web/vercel.json says when; a test keeps the two lists the same. */
export const SCHEDULED: readonly string[] = [
  "/api/push/send",
  "/api/cron/reminders",
  "/api/cron/papers",
  "/api/cron/jobs",
  "/api/cron/rulebook",
  "/api/cron/events",
];

/** True when the scheduler itself is calling: one of its own addresses, with its key. */
export function schedulerCall(path: string, header: string | null, secret = process.env.CRON_SECRET): boolean {
  return SCHEDULED.includes(path) && cronAuthorized(header, secret);
}
