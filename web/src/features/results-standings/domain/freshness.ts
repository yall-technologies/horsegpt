// Freshness per source (W44, RS-45): "Updated 2 hours ago", and which source a standings board reads.
// The database gives the age in minutes and whether the source is stale (results_stale_hours setting); this only words it.

const MIN_PER_HOUR = 60;
const MIN_PER_DAY = 1440;
const UNITS: [string, number][] = [["day", MIN_PER_DAY], ["hour", MIN_PER_HOUR], ["minute", 1]];

export function updatedAgo(ageMinutes: number | null | undefined): string {
  if (ageMinutes == null || !Number.isFinite(ageMinutes) || ageMinutes < 0) return "Not updated yet";
  if (ageMinutes < 1) return "Updated just now";
  const [unit, size] = UNITS.find(([, s]) => ageMinutes >= s) ?? UNITS[UNITS.length - 1]!;
  const n = Math.floor(ageMinutes / size);
  return `Updated ${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

// The results source behind a standings board key.
export function boardSource(board: string): string {
  if (board.startsWith("prca_")) return "prca";
  if (board.startsWith("wpra_")) return "wpra";
  if (board.startsWith("eq_")) return "equine";
  return "barrel";
}
