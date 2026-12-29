// What a saved Coggins says, for the screens that tell a member whether it is good, and what to do when it isn't.
// Negative is the one list in coggins-plain.ts, the same as the database's; positive is as wide as event check-in's. Pure; tests/unit/coggins-answer.test.mjs.
import { plainNegative } from "../../../../lib/coggins-plain.ts";
import { gateCoggins } from "./coggins-scan.ts";

/** "none" is anything that isn't plainly negative or positive: no result, one still waiting, or words nobody knows. */
export type CogginsAnswer = "negative" | "positive" | "none";

const ANY_DAY = "2026-01-01"; // the same day three times, so only the result decides
export function cogginsAnswer(result: unknown): CogginsAnswer {
  const { state } = gateCoggins({ testedOn: ANY_DAY, expiresOn: ANY_DAY, result: typeof result === "string" ? result : null }, ANY_DAY);
  if (state === "positive") return "positive";
  return plainNegative(result) ? "negative" : "none";
}

/** Why a Coggins doesn't count, and what the member does next. */
export const COGGINS_WHY: Readonly<Record<Exclude<CogginsAnswer, "negative">, string>> = {
  positive: "The newest one is positive. Call your vet now; a positive horse can't travel or show.",
  none: "The newest one has no negative result saved, so it doesn't count yet. Look at the paper and add it again with its result.",
};
export const COGGINS_MISSING = "None on file. Scan the paper or type it in.";
export const COGGINS_RUN_OUT = "It has run out. Book the vet for a new test, then add the new paper.";
export const COGGINS_LOOK = "It can't be counted as it was saved. Look at the paper and add it again with its result.";

/** Why this horse isn't ready, from its newest Coggins. Only for a horse the readiness check already said no to. */
export function whyNotReady(paper: { answer: CogginsAnswer; goodUntil: string } | null, today: string): string {
  if (!paper) return COGGINS_MISSING;
  if (paper.answer !== "negative") return COGGINS_WHY[paper.answer];
  return paper.goodUntil < today ? COGGINS_RUN_OUT : COGGINS_LOOK;
}
