const MINUTE_MS = 60_000, HOUR = 60, DAY = 1440;
/** "2 days 4 h", "3 h 5 min", "12 min", or nothing once it has passed. */
export function countdown(at: string, now: number): string | null {
  const m = Math.ceil((Date.parse(at) - now) / MINUTE_MS);
  if (!(m > 0)) return null;
  const d = Math.floor(m / DAY), h = Math.floor((m % DAY) / HOUR);
  return d ? `${d} ${d === 1 ? "day" : "days"} ${h} h` : h ? `${h} h ${m % HOUR} min` : `${m} min`;
}
