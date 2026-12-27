// Does each horse's Coggins and health certificate meet every state on the trip, on every day it is needed? No server imports.
export type EntryRule = {
  state: string; cogginsDays: number | null; cogginsWords: string; foalWords: string | null; certificateDays: number | null; certificateWords: string;
  permitWords: string | null; otherWords: string | null; sourceName: string; sourceUrl: string; checkedOn: string;
};
export type PaperJudge = "ok" | "old" | "missing" | "runs_out" | "after_leaving";
export type StateNeed = { state: string; days: number; ruleKnown: boolean };

const DAY_MS = 86_400_000;
const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** ok on the way out; "after_leaving" when it is dated past the leave day, so it can't be in the truck; "runs_out" when it is good to go in but too old by the drive home. */
export function judgePaper(dated: string | null | undefined, enterOn: string, backOn: string | null, days: number): PaperJudge {
  if (!dated) return "missing";
  if (daysFrom(dated, enterOn) < 0) return "after_leaving";
  if (daysFrom(dated, enterOn) > days) return "old";
  return backOn && daysFrom(dated, backOn) > days ? "runs_out" : "ok";
}

/** The strictest number of days across the states, and whether each came from a checked rule. */
export function strictest(states: string[], rules: Map<string, EntryRule>, pick: "cogginsDays" | "certificateDays", general: number): { days: number; states: string[]; allKnown: boolean } | null {
  if (!states.length) return null;
  const needs = states.map((state): StateNeed => { const d = rules.get(state)?.[pick] ?? null; return { state, days: d ?? general, ruleKnown: d !== null }; });
  const days = Math.min(...needs.map((n) => n.days));
  return { days, states: needs.filter((n) => n.days === days).map((n) => n.state), allKnown: needs.every((n) => n.ruleKnown) };
}

/** The states on the trip whose own page gives no number, so the usual one stands in for them. */
export const noNumber = (states: string[], rules: Map<string, EntryRule>, pick: "cogginsDays" | "certificateDays") => states.filter((s) => (rules.get(s)?.[pick] ?? null) === null);
