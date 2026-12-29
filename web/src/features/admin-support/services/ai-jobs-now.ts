import "server-only";
import { aiReady, isOwnHost, isOwnModel, type AiJob, type Route } from "@core/ai";
import { liveText } from "@core/policy/live";
import type { AiPool } from "../domain/ai-pool-rows";

const JOBS: readonly { job: AiJob; route: Route; label: string }[] = [
  { job: "chat", route: "tools", label: "Chat answers" },
  { job: "papers", route: "vision", label: "Reading papers" },
  { job: "photos", route: "vision", label: "Photo and video looks" },
  { job: "facts", route: "fast", label: "Learning facts" },
  { job: "ads", route: "tools", label: "Ad writer" },
];

/** What Admin should know now: the jobs no AI can do, and the models on an account of ours that count as cloud because they aren't named. */
export async function aiJobsNow(pool: AiPool): Promise<{ stopped: string[]; asCloud: string[] }> {
  const [ready, hosts, models] = await Promise.all([Promise.all(JOBS.map((j) => aiReady(j.route, j.job))), liveText("ai_own_hosts"), liveText("ai_own_models")]);
  const own = new Map(pool.accounts.filter((a) => a.runs_on === "own").map((a) => [a.id, a]));
  const asCloud = pool.models.filter((m) => {
    const account = own.get(m.account_id);
    return account && !(isOwnHost(account.base_url, hosts) && isOwnModel(m.model_id, models));
  }).map((m) => m.model_id);
  return { stopped: JOBS.filter((_, i) => !ready[i]).map((j) => j.label), asCloud };
}
