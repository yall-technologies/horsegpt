import type { Day } from "../../../../lib/weather-core.ts";

// Weather worth knowing before a trailer pulls out. The lines come from Admin.
export type HaulLines = { heatF: number; coldF: number; rainPercent: number };
export type HaulWarning = { level: "caution" | "info"; words: string };

const WINDY_MPH = 30;

export function haulWarnings(d: Day, lines: HaulLines): HaulWarning[] {
  const out: HaulWarning[] = [];
  if (d.highF !== null && d.highF >= lines.heatF) out.push({ level: "caution", words: `Hot: up to ${d.highF}°F. Haul early or late, open the vents and offer water at every stop.` });
  if (d.lowF !== null && d.lowF <= lines.coldF) out.push({ level: "caution", words: `Cold: down to ${d.lowF}°F. Watch for ice, and keep air moving without a draft on the horses.` });
  if (d.rainPct !== null && d.rainPct >= lines.rainPercent) out.push({ level: "info", words: `${d.rainPct}% chance of rain or snow. Slow down and leave more room to stop.` });
  if ((d.windMph ?? 0) >= WINDY_MPH) out.push({ level: "caution", words: `Wind up to ${d.windMph} mph. A light trailer gets pushed around.` });
  return out;
}
