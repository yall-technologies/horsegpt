import { MPS_TO_MPH } from "./ride-words.ts";
import { GAIT_BANDS, type GaitBands } from "./track-math.ts";
import type { ListEntry } from "./ride-lists.ts";

const USUAL = "horse";

/** The speed bands for this horse: Admin keeps them in mph by type, and the type is read from the breed. */
export function bandsFor(breed: string | null | undefined, list: readonly ListEntry<"gait_band">[]): GaitBands {
  const b = (breed ?? "").toLowerCase();
  const row = (b ? list.find((e) => e.detail.words?.some((w) => b.includes(w))) : undefined) ?? list.find((e) => e.key === USUAL);
  const d = row?.detail;
  if (!d?.stand || !d.walk || !d.trot || !d.canter) return GAIT_BANDS;
  return { stand: d.stand / MPS_TO_MPH, walk: d.walk / MPS_TO_MPH, trot: d.trot / MPS_TO_MPH, canter: d.canter / MPS_TO_MPH };
}
