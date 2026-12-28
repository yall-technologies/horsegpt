import { MINUTES_PER_HOUR } from "./measures.ts";
/** What one ride earns: a flat rate per ride, or an hourly rate times the minutes. Null when there is no rate. */
export function rideAmountCents(l: { rate_cents: number | null; rate_per: string | null; minutes: number | null }): number | null {
  if (l.rate_cents == null) return null;
  if (l.rate_per === "hour") return l.minutes ? Math.round((l.rate_cents * l.minutes) / MINUTES_PER_HOUR) : null;
  return l.rate_cents;
}

/** Billable rides added up for each client: { client, rides, minutes, cents, unpriced }. Biggest first. */
export function billableByClient(rows: { riding_for: string | null; billable: boolean; rate_cents: number | null; rate_per: string | null; minutes: number | null }[]) {
  const m = new Map<string, { client: string; rides: number; minutes: number; cents: number; unpriced: number }>();
  for (const r of rows) {
    if (!r.billable) continue;
    const client = r.riding_for?.trim() || "No client named";
    const e = m.get(client) ?? { client, rides: 0, minutes: 0, cents: 0, unpriced: 0 };
    e.rides += 1; e.minutes += r.minutes ?? 0;
    const c = rideAmountCents(r);
    if (c == null) e.unpriced += 1; else e.cents += c;
    m.set(client, e);
  }
  return [...m.values()].sort((a, b) => b.cents - a.cents);
}
