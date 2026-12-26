// What a show office types about who can enter and how. Empty means no rule.
const LIMIT_MAX = 5000, AGE_MAX = 120, ADDRESS_MAX = 200, HOW_MAX = 300, TERMS_MAX = 4000, MEMBER_MAX = 120;
export const RULE_LENGTHS = { address: ADDRESS_MAX, how: HOW_MAX, terms: TERMS_MAX, membership: MEMBER_MAX } as const;

export type ClassRuleRow = { entry_limit: number | null; min_age: number | null; max_age: number | null; needs_membership: string | null; team_event: boolean };
export type EventRuleRow = { address: string | null; enter_how: string | null; entry_terms: string | null };

const words = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || null;
/** Null when empty, "bad" when it isn't a whole number in range. */
function whole(f: FormData, k: string, min: number, max: number): number | null | "bad" {
  const v = String(f.get(k) ?? "").trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : "bad";
}

export function readClassRules(f: FormData): { row: ClassRuleRow } | { error: string } {
  const entry_limit = whole(f, "entry_limit", 1, LIMIT_MAX), min_age = whole(f, "min_age", 0, AGE_MAX), max_age = whole(f, "max_age", 0, AGE_MAX);
  if (entry_limit === "bad") return { error: `The most entries should be a number from 1 to ${LIMIT_MAX}.` };
  if (min_age === "bad" || max_age === "bad") return { error: `Ages should be numbers from 0 to ${AGE_MAX}.` };
  if (min_age !== null && max_age !== null && max_age < min_age) return { error: "The oldest age can't be under the youngest." };
  return { row: { entry_limit, min_age, max_age, needs_membership: words(f, "needs_membership", MEMBER_MAX), team_event: f.get("team_event") === "on" } };
}
export const readEventRules = (f: FormData): EventRuleRow => ({ address: words(f, "address", ADDRESS_MAX), enter_how: words(f, "enter_how", HOW_MAX), entry_terms: words(f, "entry_terms", TERMS_MAX) });
