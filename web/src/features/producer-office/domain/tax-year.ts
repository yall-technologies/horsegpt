// The years the tax list can show: this one and a few before it.
const YEARS_SHOWN = 6;
export const taxYears = (now: number) => Array.from({ length: YEARS_SHOWN }, (_, i) => now - i);
export function pickYear(value: string | null | undefined, now: number): number {
  const year = Number(value);
  return taxYears(now).includes(year) ? year : now;
}
