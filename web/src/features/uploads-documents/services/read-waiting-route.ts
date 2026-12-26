import "server-only";
import { AiBlocked, assertAiAllowed } from "@core/ai";
import { timedJob } from "@core/jobs/timed-job";
import { drainReadQueue } from "./read-queue";

// No new paper is started after this long, so the last one has time to finish.
const STOP_AFTER_MS = 100_000;

/** GET /api/cron/papers, every 5 minutes (web/vercel.json): reads papers still waiting, so nobody has to open the Uploads screen. */
export const readWaitingGet = timedJob("paper reading", async () => {
  try {
    await assertAiAllowed();
  } catch (e) {
    if (e instanceof AiBlocked) return { read: 0, failed: 0, skipped: e.message };
    throw e;
  }
  return drainReadQueue(undefined, Date.now() + STOP_AFTER_MS);
});
