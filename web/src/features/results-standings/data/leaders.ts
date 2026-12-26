import "server-only";
import { liveText } from "@core/policy/live";
import { registryRows } from "@/lib/registry-read";
import { skipWords, type LeadersPick } from "../domain/leaders";

export type Leader = { ref: string; name: string; runs: number; class_results: number; money: number; first_date: string | null; last_date: string | null };
export type ArenaLeader = { ref: string; name: string; runs: number; last_date: string | null };
const notNames = async () => skipWords(await liveText("results_leaders_skip"));

/** The leaders of the results we hold, from the nightly totals, and the share of the results that names one. Null when they didn't load. */
export async function leaders(pick: LeadersPick, most: number): Promise<{ rows: Leader[]; covered: number | null } | null> {
  const got = await registryRows<Leader & { covered: number | null }>("horsegpt_result_leaders",
    { p_kind: pick.kind, p_by: pick.by, p_years: pick.years === "all" ? 0 : Number(pick.years), p_skip: await notNames(), p_limit: most });
  if (got.state !== "ok") return null;
  const covered = got.rows[0]?.covered;
  return { covered: covered == null ? null : Number(covered), rows: got.rows.map((r) => ({ ...r, runs: Number(r.runs), class_results: Number(r.class_results), money: Number(r.money ?? 0) })) };
}

/** Who ran most at one arena. Null when it didn't load. */
export async function arenaLeaders(venue: string, kind: "rider" | "horse", most: number): Promise<ArenaLeader[] | null> {
  const got = await registryRows<ArenaLeader>("horsegpt_arena_leaders", { p_venue: venue, p_kind: kind, p_skip: await notNames(), p_limit: most });
  return got.state === "ok" ? got.rows.map((r) => ({ ...r, runs: Number(r.runs) })) : null;
}
