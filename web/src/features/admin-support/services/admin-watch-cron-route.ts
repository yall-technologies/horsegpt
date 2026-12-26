import "server-only";
import { timedJob } from "@core/jobs/timed-job";

/** GET /api/cron/admin, every few minutes (web/vercel.json): planned rule changes, quiet tickets, alerts and the evening report. */
export const adminWatchCron = timedJob("admin watch", async (svc) => {
  const { data, error } = await svc.rpc("svc_watch");
  if (error) throw new Error(`the watch did not run: ${error.code}`);
  const said = data as { plans: number; closed: number; alerts: number; report: boolean };
  return { plans: said.plans, closed: said.closed, alerts: said.alerts, reports: said.report ? 1 : 0 };
});
