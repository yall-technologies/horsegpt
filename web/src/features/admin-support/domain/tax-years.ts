const FIRST_YEAR = 2026;

/** The years a tax file can be made for, newest first. HorseGPT paid nobody before 2026. */
export function taxYears(now: Date): number[] {
  const last = Math.max(now.getUTCFullYear(), FIRST_YEAR);
  return Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => last - i);
}
