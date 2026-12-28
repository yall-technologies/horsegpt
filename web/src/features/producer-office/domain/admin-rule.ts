// What an admin typed for a payout rule, checked and shaped for payout_rule_save. Only relative imports: tests load this.
import { textToPlaces, textToSplits, type Parsed } from "./rule-text.ts";

export type Typed = (name: string) => string;
export type RulePayload = Record<string, unknown>;
const MAX_GAPS = 5;
const MAX_DIVISIONS = 6;
const HUNDRED = 100;
const NAME = { min: 2, max: 80 } as const;

const bad = (error: string) => ({ ok: false as const, error });

export function ruleFromTyped(typed: Typed, bigAddedCents: number | null): Parsed<RulePayload> {
  const name = typed("name");
  if (name.length < NAME.min || name.length > NAME.max) return bad(`Give the rule a name of ${NAME.min} to ${NAME.max} letters.`);
  const gaps = typed("gaps").split(/[,;\s]+/).filter(Boolean).map(Number);
  if (!gaps.length || gaps.length > MAX_GAPS || gaps.some((g) => !Number.isFinite(g) || g < 0)) return bad(`Gaps: type 1 to ${MAX_GAPS} numbers of seconds, like 0.5 or 0.5, 0.5, 1.`);
  const places = textToPlaces(typed("places"));
  if (!places.ok) return places;
  const splits = textToSplits(typed("division_splits"));
  if (!splits.ok) return splits;
  const divisions = typed("divisions") ? Number(typed("divisions")) : null;
  if (divisions !== null && !(Number.isInteger(divisions) && divisions >= 1 && divisions <= MAX_DIVISIONS)) return bad(`Divisions: type a number from 1 to ${MAX_DIVISIONS}, or leave it empty.`);
  if (typed("big_added") && (bigAddedCents === null || bigAddedCents < 0)) return bad("Big added money: type dollars, like 1,000.");
  const percents: Record<string, number | null> = {};
  for (const [key, label] of [["payback_pct", "Payback"], ["max_office_pct", "Most the office keeps"], ["big_max_office_pct", "Most the office keeps with big added money"], ["flyer_office_pct", "Flyer line"]] as const) {
    const raw = typed(key).replace(/%/g, "").trim();
    const value = raw ? Number(raw) : null;
    if (value !== null && !(value >= 0 && value <= HUNDRED)) return bad(`${label}: type a percent from 0 to 100, or leave it empty.`);
    percents[key] = value;
  }
  return {
    ok: true,
    value: {
      name, association: typed("association"), note: typed("note"), divisions, gaps, places: places.value, division_splits: splits.value,
      ...percents, big_added_cents: bigAddedCents, added_split: typed("added_split"), unfilled: typed("unfilled"), prize_tie: typed("prize_tie"),
      active: typed("active") === "on",
    },
  };
}
