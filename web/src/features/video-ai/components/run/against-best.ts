import { formatMs } from "@/lib/tools/runs";
import { legTone } from "../../domain/pattern-map";

/** How one leg compares with the best run, in words. */
export function againstBest(lostMs: number | null): string {
  const tone = legTone(lostMs);
  if (lostMs === null || tone === "none") return "Nothing to compare";
  if (tone === "even") return "Same";
  return `${formatMs(Math.abs(lostMs))} ${tone === "lost" ? "slower" : "faster"}`;
}
