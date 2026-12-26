// A run a rider typed that can't be right as it stands. It is only pointed out: nothing is blocked or changed.
import type { BestRules } from "../../../../lib/best-results.ts";

export type Typed = { id: string; owner_id: string; horse_name: string | null; class_name: string | null; discipline: string | null; run_on: string; time_text: string | null; time_seconds: number | null; score: number | null };
export type Odd = "range" | "twice";
export const ODD_LABEL: Record<Odd, string> = {
  range: "This time or score is outside what one run in this sport can have. Check it.",
  twice: "The same run is here twice.",
};
const same = (r: Typed) => [r.owner_id, r.run_on, r.horse_name?.trim().toLowerCase(), r.class_name?.trim().toLowerCase(), r.time_text?.trim()].join("|");

export function oddOf(run: Typed, all: Typed[], rules: BestRules): Odd[] {
  const rule = rules.sports.get(run.discipline?.trim().toLowerCase() ?? "");
  const value = rule && (rule.win === "fastest" ? run.time_seconds || null : run.score);
  const range = rule && value != null && (value < rule.from || value > rule.to);
  const twice = Boolean(run.time_text) && all.some((o) => o.id !== run.id && same(o) === same(run));
  return [...(range ? ["range" as const] : []), ...(twice ? ["twice" as const] : [])];
}
