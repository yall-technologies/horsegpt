// Side pot: a practice sum only. HorseGPT takes no money and holds no pot; the person running it does.
import { splitCents } from "../../../../lib/producer-core.ts";
import { positive } from "./shared.ts";

const PLACES_MOST = 10;
const RIDERS_MOST = 5000;
export function sidePot(i: { riders: number; feeCents: number; keptPct: number; placePcts: number[] }) {
  const total = Math.round(i.placePcts.reduce((a, b) => a + b, 0) * 100) / 100;
  if (!Number.isInteger(i.riders) || !positive(i.riders) || i.riders > RIDERS_MOST || !positive(i.feeCents)) return null;
  if (!(i.keptPct >= 0 && i.keptPct < 100) || !i.placePcts.length || i.placePcts.length > PLACES_MOST || i.placePcts.some((p) => !positive(p))) return null;
  if (total !== 100) return { error: `The places add up to ${total}%. They should add up to 100%.` as const };
  const inCents = i.riders * i.feeCents;
  const kept = Math.round((inCents * i.keptPct) / 100);
  const pot = inCents - kept;
  return { inCents, kept, pot, places: splitCents(pot, i.placePcts) };
}
