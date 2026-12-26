import "server-only";
import { liveText } from "@core/policy/live";
import { registryRows } from "@/lib/registry-read";
import { skipWords, type LeadersPick } from "../domain/leaders";

export type Leader = { ref: string; name: string; runs: number; class_results: number; money: number; first_date: string | null; last_date: string | null };

/** The leaders of the results we hold, from the nightly totals. Null when they didn't load. */
export async function leaders(pick: LeadersPick, most: number): Promise<Leader[] | null> {
  const got = await registryRows<Leader>("horsegpt_result_leaders", { p_kind: pick.kind, p_by: pick.by, p_skip: skipWords(await liveText("results_leaders_skip")), p_limit: most });
  return got.state === "ok" ? got.rows.map((r) => ({ ...r, runs: Number(r.runs), class_results: Number(r.class_results), money: Number(r.money ?? 0) })) : null;
}
