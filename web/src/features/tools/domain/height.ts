// Height: 1 hand is exactly 4 inches; 15.2 hands is 15 hands 2 inches, 62 inches, 157.5 cm. A half inch stays: 62.5 in is 15.2½.
import { CM_PER_IN, IN_PER_HAND } from "../../../../lib/units-system.ts";
import { positive } from "./shared.ts";

const TALLEST_IN = 120;
const HALVES = 2;
/** FEI and US Equestrian: a pony is no taller than 14.2 hands. */
export const PONY_MAX_IN = 58;
export function heightAll(inches: number): { inches: number; cm: number; hands: string; pony: boolean } | null {
  if (!positive(inches) || inches > TALLEST_IN) return null;
  const halves = Math.round(inches * HALVES);
  const whole = Math.floor(halves / HALVES);
  const hands = `${Math.floor(whole / IN_PER_HAND)}.${whole % IN_PER_HAND}${halves % HALVES ? "½" : ""}`;
  return { inches, cm: inches * CM_PER_IN, hands, pony: inches <= PONY_MAX_IN };
}
