// What a show office types about who can enter and how. Empty means no rule.
const LIMIT_MAX = 5000, AGE_MAX = 120, ADDRESS_MAX = 200, HOW_MAX = 300, TERMS_MAX = 4000, MEMBER_MAX = 120;
const REGISTRY_MAX = 80, HORSE_AGE_MAX = 60, COVER_MAX = 40, GROUND_MAX = 60;
export const RULE_LENGTHS = { address: ADDRESS_MAX, how: HOW_MAX, terms: TERMS_MAX, membership: MEMBER_MAX } as const;

export type ClassRuleRow = { entry_limit: number | null; min_age: number | null; max_age: number | null; needs_membership: string | null; team_event: boolean;
  registered_only: boolean; registry: string | null; min_horse_age: number | null; max_horse_age: number | null;
};
export type EventRuleRow = { address: string | null; enter_how: string | null; entry_terms: string | null; cover: string | null; ground: string | null };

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
  const min_horse_age = whole(f, "min_horse_age", 0, HORSE_AGE_MAX), max_horse_age = whole(f, "max_horse_age", 0, HORSE_AGE_MAX);
  if (min_horse_age === "bad" || max_horse_age === "bad") return { error: `Horse ages should be numbers from 0 to ${HORSE_AGE_MAX}.` };
  if (min_horse_age !== null && max_horse_age !== null && max_horse_age < min_horse_age) return { error: "The oldest horse age can't be under the youngest." };
  return { row: { entry_limit, min_age, max_age, needs_membership: words(f, "needs_membership", MEMBER_MAX), team_event: f.get("team_event") === "on",
    registered_only: f.get("registered_only") === "on", registry: words(f, "registry", REGISTRY_MAX), min_horse_age, max_horse_age } };
}
export const readEventRules = (f: FormData): EventRuleRow => ({ address: words(f, "address", ADDRESS_MAX), enter_how: words(f, "enter_how", HOW_MAX), entry_terms: words(f, "entry_terms", TERMS_MAX),
  cover: words(f, "cover", COVER_MAX), ground: words(f, "ground", GROUND_MAX) });
