import type { SessionStep } from "./ride-lists.ts";
import { MS_PER_MINUTE } from "../../../core/config/units.ts";

export type StepNow = { index: number; step: SessionStep; next: SessionStep | null; leftMs: number };

/** Which step of a timed session the rider is in. Null once every step is ridden. */
export function stepAt(steps: readonly SessionStep[], elapsedMs: number): StepNow | null {
  let end = 0;
  for (let index = 0; index < steps.length; index++) {
    const step = steps[index]!;
    end += step.minutes * MS_PER_MINUTE;
    if (elapsedMs < end) return { index, step, next: steps[index + 1] ?? null, leftMs: end - elapsedMs };
  }
  return null;
}
