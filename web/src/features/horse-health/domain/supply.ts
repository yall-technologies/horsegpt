export type Supply = { left: number; needed: number; low: boolean };

/** How many doses are left of what was on hand, and whether that runs short. */
export function supplyOf(o: { onHand: number | null; given: number; open: number; refillAt: number }): Supply | null {
  if (o.onHand == null) return null;
  const left = Math.max(0, o.onHand - o.given), needed = Math.max(0, o.open);
  return { left, needed, low: left < needed && left <= o.refillAt };
}
const doses = (n: number) => `${n} dose${n === 1 ? "" : "s"}`;
export function supplyWords(s: Supply): string {
  if (!s.needed) return "Every dose has been given.";
  if (s.left >= s.needed) return `${doses(s.left)} on hand, enough to finish.`;
  return `${doses(s.left)} on hand and ${s.needed} still to give.${s.low ? " Time for a refill." : ""}`;
}
