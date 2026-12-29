import { daysBetween } from "../../../../lib/care-dates.ts";

export type PaperState = { tone: "ok" | "warn" | "danger"; words: string };
/** answer: what a Coggins says. Left out for a paper that has no result, such as a health certificate. */
type Dated = { expiresOn: string | null; answer?: "negative" | "positive" | "none" } | undefined;

/** Whether a dated paper still counts today. */
export function paperState(paper: Dated, today: string, soonDays: number): PaperState {
  if (!paper) return { tone: "danger", words: "Missing" };
  if (paper.answer === "positive") return { tone: "danger", words: "Positive, call your vet" };
  const open: PaperState | null = paper.answer === "none" ? { tone: "danger", words: "No negative result saved" } : null;
  if (!paper.expiresOn) return open ?? { tone: "warn", words: "On file, no end date" };
  const left = daysBetween(today, paper.expiresOn);
  if (left < 0) return { tone: "danger", words: "Expired" };
  if (open) return open;
  if (left > soonDays) return { tone: "ok", words: "Current" };
  return { tone: "warn", words: left === 0 ? "Runs out today" : `Runs out in ${left} ${left === 1 ? "day" : "days"}` };
}
