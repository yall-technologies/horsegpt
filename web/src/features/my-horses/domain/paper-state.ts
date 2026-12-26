import { daysBetween } from "../../../../lib/care-dates.ts";

export type PaperState = { tone: "ok" | "warn" | "danger"; words: string };
type Dated = { expiresOn: string | null } | undefined;

/** Whether a dated paper still counts today. */
export function paperState(paper: Dated, today: string, soonDays: number): PaperState {
  if (!paper) return { tone: "danger", words: "Missing" };
  if (!paper.expiresOn) return { tone: "warn", words: "On file, no end date" };
  const left = daysBetween(today, paper.expiresOn);
  if (left < 0) return { tone: "danger", words: "Expired" };
  if (left > soonDays) return { tone: "ok", words: "Current" };
  return { tone: "warn", words: left === 0 ? "Runs out today" : `Runs out in ${left} ${left === 1 ? "day" : "days"}` };
}
