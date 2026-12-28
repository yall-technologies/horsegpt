// Is this goal already on the list? Nearly the same words, or the same count for the same horse.
const SMALL_WORDS = new Set(["a", "an", "and", "the", "to", "of", "in", "on", "for", "at", "my", "our", "with", "i", "will"]);

export type GoalShape = { title: string; kind: string; animalId: string | null };

export const titleKey = (title: string) =>
  title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").split(/[^a-z0-9]+/).filter((w) => w && !SMALL_WORDS.has(w)).join(" ");

/** Kinds counted from rides: two of one kind for the same horse say the same thing. */
const COUNTED = new Set(["rides_per_week", "minutes_per_week", "run_time", "distance_month"]);

export function sameGoal(a: GoalShape, b: GoalShape): boolean {
  if (COUNTED.has(a.kind) && a.kind === b.kind && a.animalId === b.animalId) return true;
  const key = titleKey(a.title);
  return key !== "" && key === titleKey(b.title);
}
