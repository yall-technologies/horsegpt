// Which progress charts a member keeps at the front. Pins live with the other riding choices.
export const CHART_PINS = ["chart_sessions", "chart_minutes", "chart_distance"] as const;
export type ChartPin = (typeof CHART_PINS)[number];
export const isChartPin = (p: string): p is ChartPin => (CHART_PINS as readonly string[]).includes(p);

export const togglePin = (pins: readonly string[], pin: ChartPin) => (pins.includes(pin) ? pins.filter((p) => p !== pin) : [...pins, pin]);

/** Pinned charts first, in the order they were pinned; the rest in their usual order. */
export function pinnedFirst<T extends { pin: ChartPin }>(charts: readonly T[], pins: readonly string[]): T[] {
  const rank = (c: T) => (pins.includes(c.pin) ? pins.indexOf(c.pin) : pins.length + CHART_PINS.indexOf(c.pin));
  return [...charts].sort((a, b) => rank(a) - rank(b));
}
