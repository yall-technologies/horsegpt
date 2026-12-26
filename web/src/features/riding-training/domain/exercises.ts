import type { NamedExercise } from "./plan-items.ts";

// Names for the exercise groups. A row in the list "workout_group" with the same key replaces the name here.
const GROUP_WORDS: Record<string, string> = {
  groundwork: "Groundwork", flatwork: "Flatwork", speed: "Barrels and speed", reining: "Reining and ranch",
  jumping: "Jumping", conditioning: "Conditioning", rider: "Rider",
};
export const OTHER_GROUP = "other";

export type ExerciseView = NamedExercise & { id: string; detail: { group?: string; video?: string } };
export type Group = { key: string; label: string };

/** Every group a member can pick: the built-in ones, then Admin's, then any an exercise uses. */
export function exerciseGroups(admin: readonly { key: string; label: string }[], used: readonly { detail: { group?: string } }[] = []): Group[] {
  const names = new Map(Object.entries(GROUP_WORDS));
  for (const g of admin) names.set(g.key, g.label);
  for (const e of used) {
    const key = e.detail.group || OTHER_GROUP;
    if (!names.has(key)) names.set(key, key === OTHER_GROUP ? "Other" : key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " "));
  }
  return [...names].map(([key, label]) => ({ key, label }));
}

/** Exercises matching the search words, under their group. Empty groups are left out. */
export function groupExercises<E extends ExerciseView>(list: readonly E[], groups: readonly Group[], search = ""): (Group & { rows: E[] })[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (e: E, group: string) => words.every((w) => `${e.label} ${e.detail.how ?? ""} ${group}`.toLowerCase().includes(w));
  return groups.map((g) => ({ ...g, rows: list.filter((e) => (e.detail.group || OTHER_GROUP) === g.key && hit(e, g.label)) })).filter((g) => g.rows.length);
}

/** A lesson or tutorial address that is safe to link: a secure web address or a page in this app. */
export const videoHref = (v: unknown) => (typeof v === "string" && /^(https:\/\/[^\s]+|\/(?!\/)[^\s\\]*)$/.test(v.trim()) ? v.trim() : null);
