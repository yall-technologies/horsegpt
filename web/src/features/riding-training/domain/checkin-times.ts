import { MINUTES_PER_HOUR } from "./measures.ts";

const HOURS = ["1", "2", "3", "5"];
type Choice = { value: string; label: string };

const words = (min: number) => {
  const h = Math.floor(min / MINUTES_PER_HOUR), m = min % MINUTES_PER_HOUR;
  const hours = h ? `${h} ${h === 1 ? "hour" : "hours"}` : "";
  return [hours, m ? `${m} minutes` : ""].filter(Boolean).join(" ");
};
const choice = (min: number): Choice => ({ value: String(min), label: `In ${words(min)}` });

/** How long until back: whole hours up to Admin's longest, the usual time if it isn't one of them, or a clock time (""). */
export function backChoices(usualMin: number, maxHours: number): Choice[] {
  const mins = [...new Set([...HOURS.map((h) => Number(h) * MINUTES_PER_HOUR), usualMin])].filter((m) => m <= maxHours * MINUTES_PER_HOUR);
  return [...mins.sort((a, b) => a - b).map(choice), { value: "", label: "At a time" }];
}
export const MORE_TIME: Choice[] = [{ value: "30", label: "30 more minutes" }, { value: "60", label: "1 more hour" }];

export type CheckinEnd = "closed" | "gone" | "failed";
/** What the database said when a check-in was closed. "failed" (weak signal, a busy server) means it is still open, so the phone must keep it. */
export const checkinEnd = (error: string | null): CheckinEnd => (error === null ? "closed" : error.includes("HG_NOT_FOUND") ? "gone" : "failed");
