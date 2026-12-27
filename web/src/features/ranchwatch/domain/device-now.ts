// What a device looks like right now, from its last reading. No database here, so it is tested on its own.
export type Now = { last_value: number | null; last_state: string | null; last_at: string | null; low_at: number | null; high_at: number | null; state_wanted: string | null; quiet_hours: number | null; holds: number | null };
export type Look = "none" | "fine" | "low" | "high" | "state" | "quiet";
const HOUR = 3_600_000, FULL = 100;
const set = (n: number | null): n is number => n !== null && n !== undefined;

export function lookOf(d: Now, now: number): Look {
  if (!d.last_at) return "none";
  if (set(d.quiet_hours) && now - Date.parse(d.last_at) > d.quiet_hours * HOUR) return "quiet";
  if (set(d.last_value) && set(d.low_at) && Number(d.last_value) <= Number(d.low_at)) return "low";
  if (set(d.last_value) && set(d.high_at) && Number(d.last_value) >= Number(d.high_at)) return "high";
  if (d.last_state && d.state_wanted && d.last_state !== d.state_wanted) return "state";
  return "fine";
}
/** How full a tank is, in whole percent, or null when nobody said what it holds. */
export function percentFull(d: Pick<Now, "last_value" | "holds">): number | null {
  if (!set(d.last_value) || !Number(d.holds)) return null;
  return Math.max(0, Math.min(FULL, Math.round((Number(d.last_value) / Number(d.holds)) * FULL)));
}
/** The low level filled in for a new tank or fence when the member left it blank. */
export function firstLow(kind: string, holds: number | null, rules: { fenceVolts: number; tankLowPct: number }): number | null {
  if (kind === "fence") return rules.fenceVolts;
  return (kind === "water_tank" || kind === "fuel_tank") && holds ? Math.round((holds * rules.tankLowPct) / FULL) : null;
}
