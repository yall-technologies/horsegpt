import { MS_PER_MINUTE } from "../../../core/config/units.ts";
import { DAY_HOURS, HOUR_MS } from "../config/cover-limits.ts";

export const TOLD_HOW = { phone: "By phone", email: "By email", online: "On their website or app", agent: "Through my agent" } as const;
export type ToldHow = keyof typeof TOLD_HOW;
export const TOLD_KEYS = Object.keys(TOLD_HOW) as ToldHow[];
export type Clock = { id: string; policyId: string; what: string; startedAt: string; dueAt: string; agentTold: boolean };

/** How long is left, in the unit a person thinks in. Late once the time has passed. */
export function clockLeft(dueAt: string, now: number): { late: boolean; count: number; unit: "minutes" | "hours" | "days" } {
  const gap = new Date(dueAt).getTime() - now, hours = Math.abs(gap) / HOUR_MS, late = gap <= 0;
  if (hours < 1) return { late, count: Math.max(1, Math.round((hours * HOUR_MS) / MS_PER_MINUTE)), unit: "minutes" };
  if (hours < 2 * DAY_HOURS) return { late, count: Math.floor(hours), unit: "hours" };
  return { late, count: Math.floor(hours / DAY_HOURS), unit: "days" };
}
