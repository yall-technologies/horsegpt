// Is the loaded trailer inside what it and the truck can carry? Plain sums on the numbers from the plates.
export type RigWeights = { emptyLb: number | null; maxLb: number | null };
export type LoadCheck = { loadedLb: number; overTrailer: number | null; overTruck: number | null; missing: ("trailer_empty" | "trailer_max" | "truck_tow" | "horse_weights")[] };

export function checkLoad(trailer: RigWeights, truckTowLb: number | null, horseLbs: number[], gearLb: number, horsesWithoutWeight: number): LoadCheck {
  const loadedLb = (trailer.emptyLb ?? 0) + horseLbs.reduce((a, b) => a + b, 0) + gearLb;
  const missing: LoadCheck["missing"] = [];
  if (trailer.emptyLb === null) missing.push("trailer_empty");
  if (trailer.maxLb === null) missing.push("trailer_max");
  if (truckTowLb === null) missing.push("truck_tow");
  if (horsesWithoutWeight > 0) missing.push("horse_weights");
  return {
    loadedLb,
    overTrailer: trailer.maxLb !== null && loadedLb > trailer.maxLb ? loadedLb - trailer.maxLb : null,
    overTruck: truckTowLb !== null && loadedLb > truckTowLb ? loadedLb - truckTowLb : null,
    missing,
  };
}
