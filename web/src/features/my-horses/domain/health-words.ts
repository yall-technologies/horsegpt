// Words, tile states and the small line drawing for the My Horses health card (W11). No imports (unit tested).
export type HealthRow = { measure: string; label: string; unit: string; how: string; today: number | null; target: string | null;
  alert_over: number | null; per: string | null; stop_ship: boolean | null; active: boolean | null; state: string; line: (number | null)[] };

const STATE_WORDS: Record<string, string> = { ok: "On target", watch: "Watch", alert: "Alert", reported: "Reported only", none: "No number yet" };
export const stateWord = (s: string) => STATE_WORDS[s] ?? "No number yet";

const UNIT_SHORT: Record<string, string> = { ms: " ms", percent: "%" };
export function numberWords(v: number | null | undefined, unit: string): string {
  if (v == null) return "None yet";
  const n = Number(v);
  return `${Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(1)}${UNIT_SHORT[unit] ?? ` ${unit}`}`;
}

// The six tiles from spec 10.5, in order. "switch_days" is worked out from the switch-over compare line.
export const TILES = ["saves_lost", "spoken_count_diff", "list_ms", "offline_queue", "switch_days", "open_reviews"] as const;

// Days in a row, ending today, that the switch-over compare found no differences.
export function daysAtZero(line: (number | null)[]): number {
  let n = 0;
  for (let i = line.length - 1; i >= 0; i -= 1) { if (line[i] !== 0) break; n += 1; }
  return n;
}

// Points for an SVG polyline across width x height; empty days sit on the bottom line.
export function linePoints(line: (number | null)[], width: number, height: number): string {
  if (line.length === 0) return "";
  const vals = line.map((v) => (v == null ? 0 : Number(v)));
  const top = Math.max(...vals, 1);
  const step = line.length > 1 ? width / (line.length - 1) : 0;
  return vals.map((v, i) => `${(i * step).toFixed(1)},${(height - (v / top) * height).toFixed(1)}`).join(" ");
}
