// "Is this the same horse?": words and checks shared by the page and the action (no server imports, so unit tests can load this file).
export type SameAnswer = "same" | "different";
export type SameOutcome = SameAnswer | "waiting" | "closed";
export type SameHorseAsk = {
  mine: string; other: string; name: string; my_results: number | null; other_results: number | null;
  other_riders: string | null; first_year: number | null; last_year: number | null; score: number;
};
const SLUG = /^[a-f0-9]{12}$/;
const PERCENT = 100;

/** The answer a form sent, or null when it isn't one we asked for. */
export function readAnswer(mine: string, other: string, answer: string): { mine: string; other: string; answer: SameAnswer } | null {
  if (!SLUG.test(mine) || !SLUG.test(other) || mine === other) return null;
  return answer === "same" || answer === "different" ? { mine, other, answer } : null;
}

const OUTCOMES: readonly string[] = ["same", "different", "waiting", "closed"];
export const outcomeKey = (v: unknown): string => (typeof v === "string" && OUTCOMES.includes(v) ? `horse_${v}` : "failed");
export const matchPercent = (score: number): string => `${Math.round(score * PERCENT)}%`;

const runs = (n: number | null) => `${n ?? 0} ${n === 1 ? "result" : "results"}`;
/** One line about the other horse: results and the years it ran. */
export function otherLine(a: SameHorseAsk): string {
  const years = a.first_year == null ? null : a.last_year == null || a.last_year === a.first_year ? `${a.first_year}` : `${a.first_year} to ${a.last_year}`;
  return [runs(a.other_results), years, `suggested, ${matchPercent(a.score)} match`].filter(Boolean).join(" · ");
}
