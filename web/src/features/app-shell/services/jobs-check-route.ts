import "server-only";
import { timedJob } from "@core/jobs/timed-job";

/** GET /api/cron/jobs, every 5 minutes (web/vercel.json): tells the admins when timed work is left undone. */
export const jobsCheckGet = timedJob("timed work check", async (svc) => {
  const { data, error } = await svc.rpc("run_jobs_check");
  if (error) throw new Error(`check not run: ${error.code}`);
  return { late: data };
});
