import { MAX_LATITUDE, MAX_LONGITUDE } from "../../../core/config/units.ts";

/** One GPS reading: where, and how far off the phone says it may be, in metres. */
export type Reading = { lat: number; lng: number; acc: number };
export type Fix = { lat: number; lng: number; accuracyM: number; samples: number };

export const usable = (r: Reading, ignoreM: number) =>
  Number.isFinite(r.lat) && Number.isFinite(r.lng) && Math.abs(r.lat) <= MAX_LATITUDE && Math.abs(r.lng) <= MAX_LONGITUDE && Number.isFinite(r.acc) && r.acc > 0 && r.acc <= ignoreM;

/**
 * The average of the first `samples` usable readings, better readings counting for more.
 * null until there are that many: a spot is never made up from too little. The accuracy given is the
 * readings' own average, not a smaller one, because phone GPS errors don't cancel out quickly.
 */
export function averageFix(readings: readonly Reading[], o: { samples: number; ignoreM: number }): Fix | null {
  const good = readings.filter((r) => usable(r, o.ignoreM)).slice(0, o.samples);
  if (!good.length || good.length < o.samples) return null;
  let w = 0, lat = 0, lng = 0, acc = 0;
  for (const r of good) {
    const k = 1 / (r.acc * r.acc);
    w += k; lat += r.lat * k; lng += r.lng * k; acc += r.acc * k;
  }
  return { lat: lat / w, lng: lng / w, accuracyM: acc / w, samples: good.length };
}
