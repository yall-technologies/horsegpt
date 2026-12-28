// What a goal is about, worked out from its words and the list "goal_type" (Admin's, plus the member's own).
export type GoalTypeEntry = { key: string; label: string; detail: { app?: string; subject?: "horse" | "rider" | "barn" | "business"; words?: string[] } };

const ENDINGS = "(?:s|es|ing|ed)?";
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A word or phrase from the list, found whole ("ride" is not in "override"). */
function has(title: string, word: string): boolean {
  const w = word.trim().toLowerCase();
  if (!w) return false;
  const tail = /[a-z0-9]$/.test(w) ? `${ENDINGS}(?![a-z0-9])` : "";
  return new RegExp(`(?<![a-z0-9])${escape(w)}${tail}`).test(title);
}

/** The type whose words match most of the title. Null when none do. Ties go to the earlier one in the list. */
export function suggestType<T extends GoalTypeEntry>(title: string, list: readonly T[]): T | null {
  const t = title.toLowerCase();
  let best: T | null = null, score = 0;
  for (const e of list) {
    const s = (e.detail.words ?? []).reduce((n, w) => n + (has(t, w) ? w.length : 0), 0);
    if (s > score) { best = e; score = s; }
  }
  return best;
}

/** Which app the goal belongs to and who it is for. No type: a riding goal for the horse. */
export const whereFor = (e: GoalTypeEntry | null) => ({ app: e?.detail.app ?? "riding", subject: e?.detail.subject ?? "horse" });

export const APP_NAMES: Record<string, string> = { riding: "Riding", barn: "Barn", care: "Care", money: "Money", events: "Events", today: "Today" };
export const appName = (app: string) => APP_NAMES[app] ?? "Other";
