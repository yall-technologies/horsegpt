import "server-only";
import { liveText } from "@core/policy/live";
import { readRules, type BestRules } from "@/lib/best-results";

/** What wins in each sport, as Admin set it. When the settings can't be read, no sport has a rule and the page picks no best. */
export async function bestRules(): Promise<BestRules> {
  try {
    const [fastest, highest, lowest] = await Promise.all([liveText("best_fastest_sports"), liveText("best_highest_sports"), liveText("best_lowest_sports")]);
    return readRules({ fastest, highest, lowest });
  } catch (err) {
    console.error("best-rules", err instanceof Error ? err.message : err);
    return new Map();
  }
}
