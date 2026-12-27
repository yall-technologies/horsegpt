import { STATES } from "../config/limits";
import type { Week } from "../services/rows";

const OVER = 1.5;
const timesWords = (n: number) => (Number(n) === OVER ? "time and a half" : Number(n) === 2 ? "double pay" : `${Number(n)} times the pay`);
/** The rule one week went by, in a sentence. */
export function ruleWords(w: Omit<Week, "week" | "through" | "both_ways" | "hours" | "overtime" | "double" | "extra_cents">): string {
  const where = w.rule_state === "US" ? "Federal rule" : `${STATES[w.rule_state] ?? w.rule_state} rule`;
  const after = [w.day_after && `${Number(w.day_after)} hours in a day`, w.week_after && `${Number(w.week_after)} hours in a week`].filter(Boolean).join(" or ");
  if (!after) return `${where}: no overtime for this kind of work.`;
  const parts = [`${where}: ${timesWords(w.times)} after ${after}`];
  if (w.double_after) parts.push(`${timesWords(w.double_times)} after ${Number(w.double_after)} hours in a day`);
  if (w.seventh_day) parts.push("extra pay on the seventh day worked in a row in one work week");
  return `${parts.join(", ")}.`;
}
/** What the member should know before saying yes to a line. */
export const FLAG: Record<string, string> = {
  under_18: "They are under 18. Check the hours and jobs your state allows.",
  hours_waiting: "Some clocked hours still need your yes, so they aren't in here.",
  not_by_hour: "They aren't paid by the hour, so overtime isn't worked out. Some of these workers are still owed it.",
  no_overtime: "You turned overtime off for them.",
  no_setup: "Pick your state and the kind of work, so overtime can be worked out.",
  state_not_listed: "We don't have a rule for this state, so the federal one was used. Check your state's own rule.",
};
