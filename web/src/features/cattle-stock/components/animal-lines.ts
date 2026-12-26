// One animal's records in words, shared by its tabs, its story and the care form.
import { longDate } from "@/lib/care-dates";
import { keyFor } from "../domain/words";
import { dollars } from "../domain/money";
import type { Breeding, Care, CareStep, Cost, Use, Weight } from "../domain/types";

export const runsText = (n: number) => `${n} ${n === 1 ? "run" : "runs"}`;
export const usedText = (u: Use) => [runsText(u.runs), u.what, u.event_name, u.notes].filter(Boolean).join(" · ");
export const careText = (c: Care) => [c.kind, c.product, c.dose, c.lot_number ? `Lot ${c.lot_number}` : null, c.given_by ? `Given by ${c.given_by}` : null, c.hold_until ? `Medicine hold through ${longDate(c.hold_until)}` : null, c.notes].filter(Boolean).join(" · ");
export const weightText = (w: Weight) => [`${w.weight_lb.toLocaleString("en-US")} lb`, w.body_score === null ? null : `Body score ${w.body_score}`].filter(Boolean).join(" · ");
export const costText = (c: Cost) => [c.money_in ? "Sold for" : c.kind, dollars(c.cents), c.notes].filter(Boolean).join(" · ");

export const BREEDING_STEPS = { bred: "She was bred", check: "Pregnancy check", birth: "She gave birth", loss: "She lost it" } as const;
export const EASE = { easy: "Easy", helped: "Helped", hard: "Hard", vet: "Needed the vet" } as const;
export function breedingText(b: Breeding, sire: string | null): string {
  const carrying = b.carrying === null ? null : b.carrying ? "Carrying" : "Not carrying";
  const ease = b.ease ? EASE[b.ease as keyof typeof EASE] ?? b.ease : null;
  return [BREEDING_STEPS[b.step], sire ? `Sire: ${sire}` : null, carrying, b.due_on ? `Due ${longDate(b.due_on)}` : null, ease ? `Birth: ${ease}` : null, b.notes].filter(Boolean).join(" · ");
}

export function careStepWords(s: CareStep): string {
  const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
  return [s.kind, s.product, s.dose, s.nextDays ? `next due in ${days(s.nextDays)}` : null, s.holdDays ? `${days(s.holdDays)} before it can be sold` : null].filter(Boolean).join(", ");
}

const MALE = new Set(["bull", "buck", "ram", "male"]);
const CUT = new Set(["steer", "wether"]);
/** A female, or nobody has said: these can have breeding records. */
export const canCarry = (sex: string | null) => !sex || (!MALE.has(sex) && !CUT.has(sex));
export const canSire = (sex: string | null) => sex === "other" || (sex !== null && MALE.has(sex));
/** The calf sex choices, as the database keeps them. */
export const sexChoices = (words: string[]) => words.flatMap((label) => { const { key } = keyFor("sex", label); return key && key !== "other" ? [{ key, label }] : []; });
