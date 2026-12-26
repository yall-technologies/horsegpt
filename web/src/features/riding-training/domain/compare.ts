import type { Gaits } from "./track-math.ts";

export type Comparable = {
  distance_m: number | null; minutes: number | null; avg_speed_mps: number | null; max_speed_mps: number | null;
  climb_m: number | null; gaits: Gaits | null;
};
export type CompareKind = "distance" | "minutes" | "speed" | "seconds" | "climb";
export type CompareRow = { label: string; kind: CompareKind; a: number | null; b: number | null };

/** Both rides side by side. A row neither ride has a number for is left out. */
export function compareRides(a: Comparable, b: Comparable): CompareRow[] {
  const rows: [string, CompareKind, (r: Comparable) => number | null | undefined][] = [
    ["Distance", "distance", (r) => r.distance_m], ["Time", "minutes", (r) => r.minutes],
    ["Average speed", "speed", (r) => r.avg_speed_mps], ["Top speed", "speed", (r) => r.max_speed_mps],
    ["Walk", "seconds", (r) => r.gaits?.walk_s], ["Trot", "seconds", (r) => r.gaits?.trot_s],
    ["Canter", "seconds", (r) => r.gaits?.canter_s], ["Gallop", "seconds", (r) => r.gaits?.gallop_s],
    ["Climb", "climb", (r) => r.climb_m],
  ];
  return rows.map(([label, kind, get]) => ({ label, kind, a: get(a) ?? null, b: get(b) ?? null })).filter((r) => r.a !== null || r.b !== null);
}
