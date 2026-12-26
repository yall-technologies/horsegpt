import type { CareStep } from "../domain/types";

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
/** One step of a saved care list in words. */
export const stepWords = (s: CareStep) => [s.kind, s.product, s.dose, s.nextDays ? `due again in ${days(s.nextDays)}` : null, s.holdDays ? `can be sold after ${days(s.holdDays)}` : null].filter(Boolean).join(" · ");
