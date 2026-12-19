// "24 hours", "7 days", "90 days": how a disappearing timer (in hours) reads.
const HOURS_PER_DAY = 24;

export function timerLabel(hours: number): string {
  if (hours % HOURS_PER_DAY === 0) { const d = hours / HOURS_PER_DAY; return `${d} ${d === 1 ? "day" : "days"}`; }
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}
