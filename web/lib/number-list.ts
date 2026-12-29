/** "1, 24, 72" as [1, 24, 72]: whole numbers over 0, each once, smallest first. */
export function numberList(text: string): number[] {
  return [...new Set(text.split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b);
}

const HOURS_IN_DAY = 24, DAYS_IN_YEAR = 365;
/** 72 hours as "3 days", 1 as "1 hour". */
export function hoursWords(hours: number): string {
  const [n, unit] = hours % HOURS_IN_DAY === 0 ? [hours / HOURS_IN_DAY, "day"] : [hours, "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
export function daysWords(days: number): string {
  const [n, unit] = days % DAYS_IN_YEAR === 0 ? [days / DAYS_IN_YEAR, "year"] : [days, "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
