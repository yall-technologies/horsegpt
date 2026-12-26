// The payout choices on the class form, read from a posted form. No imports: the unit test loads this file as it is.
export type ClassPayout = {
  payout_by: "hand" | "rule"; payout_rule_id: string | null; gaps: number[] | null; added_split: "ratio" | "even" | null;
  unfilled: "even" | "places" | "keep" | null; judges: number; score_rule: "sum" | "average" | "drop_high_low";
};
// The same outer limits as the database columns.
export const GAPS_MAX = 5;
export const JUDGES_MAX = 9;
const JUDGES_TO_DROP = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ADDED_CHOICES = [["ratio", "Same share as the fees"], ["even", "Even to each division"]] as const;
export const UNFILLED_CHOICES = [["even", "Share it evenly"], ["places", "Share it by the same percents"], ["keep", "Keep it"]] as const;
export const SCORE_CHOICES = [["sum", "Add them up"], ["average", "Average them"], ["drop_high_low", "Drop the highest and lowest, then add"]] as const;

const pick = <K extends string>(list: readonly (readonly [K, string])[], v: string): K | null => list.find(([k]) => k === v)?.[0] ?? null;

export function readClassPayout(f: FormData): { row: ClassPayout } | { error: string } {
  const read = (k: string) => String(f.get(k) ?? "").trim();
  const rule = read("payout_rule");
  if (rule && !UUID.test(rule)) return { error: "Pick the payout rule again." };
  const parts = read("gaps").split(/[;,\s]+/).filter(Boolean).map(Number);
  if (parts.length > GAPS_MAX || parts.some((n) => !(Number.isFinite(n) && n > 0))) return { error: `Division gaps should be up to ${GAPS_MAX} numbers of seconds, like 0.5, 0.5, 1.` };
  const judges = Number(read("judges") || "1");
  if (!Number.isInteger(judges) || judges < 1 || judges > JUDGES_MAX) return { error: `Judges should be a number from 1 to ${JUDGES_MAX}.` };
  const score_rule = pick(SCORE_CHOICES, read("score_rule")) ?? "sum";
  if (score_rule === "drop_high_low" && judges < JUDGES_TO_DROP) return { error: `Dropping the highest and lowest needs at least ${JUDGES_TO_DROP} judges.` };
  return {
    row: {
      payout_by: rule ? "rule" : "hand", payout_rule_id: rule || null, gaps: parts.length ? parts : null,
      added_split: pick(ADDED_CHOICES, read("added_split")), unfilled: pick(UNFILLED_CHOICES, read("unfilled")), judges, score_rule,
    },
  };
}
