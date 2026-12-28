import { MAX_ITEM_MINUTES } from "../config/limits.ts";
import type { GaitName, SessionStep } from "./ride-lists.ts";

export const GAIT_CHOICES: readonly (readonly [GaitName, string])[] = [["stand", "Stand"], ["walk", "Walk"], ["trot", "Trot"], ["canter", "Canter"], ["gallop", "Gallop"]];
export const gaitWord = (g: string) => GAIT_CHOICES.find(([k]) => k === g)?.[1] ?? "Ride";
export const MAX_STEPS = 40;

/** Steps ready to save: a known gait and whole minutes. A step that isn't both is dropped. */
export function cleanSteps(raw: unknown): SessionStep[] {
  if (!Array.isArray(raw)) return [];
  return (raw as (Record<string, unknown> | null)[]).flatMap((s) => {
    const gait = GAIT_CHOICES.find(([k]) => k === s?.gait)?.[0];
    const minutes = Math.round(Number(s?.minutes));
    return gait && minutes >= 1 && minutes <= MAX_ITEM_MINUTES ? [{ gait, minutes }] : [];
  }).slice(0, MAX_STEPS);
}

export const totalMinutes = (steps: readonly { minutes: number }[] | undefined) => (steps ?? []).reduce((s, x) => s + (Number(x.minutes) || 0), 0);

/** The list with one step moved up (-1) or down (1). Past either end nothing changes. */
export function moveStep<T>(steps: readonly T[], from: number, by: -1 | 1): T[] {
  const out = [...steps];
  const to = from + by;
  if (to < 0 || to >= out.length || from < 0 || from >= out.length) return out;
  [out[from], out[to]] = [out[to]!, out[from]!];
  return out;
}
