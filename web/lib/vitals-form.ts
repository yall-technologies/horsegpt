// Vital signs for the "Temperature, pulse, breathing" record. The numbers are saved in the record's existing
// "result" text, e.g. "Temp 100.2°F, pulse 36 bpm, respiration 16/min, weight 1,150 lb".
// Normal adult resting ranges follow the AAEP (American Association of Equine Practitioners) guidance:
// temperature 99-101°F, pulse 28-44 beats/min, respiration 10-24 breaths/min.

export type VitalKey = "temp" | "pulse" | "resp" | "weight";

export const VITALS: { key: VitalKey; label: string; unit: string; short: string; min?: number; max?: number; hint: string }[] = [
  { key: "temp", label: "Temperature (°F)", unit: "°F", short: "Temp", min: 99, max: 101, hint: "Normal adult: 99 to 101°F" },
  { key: "pulse", label: "Pulse (beats per minute)", unit: "bpm", short: "pulse", min: 28, max: 44, hint: "Normal adult at rest: 28 to 44 bpm" },
  { key: "resp", label: "Breathing (breaths per minute)", unit: "/min", short: "respiration", min: 10, max: 24, hint: "Normal adult at rest: 10 to 24 per minute" },
  { key: "weight", label: "Weight (lb)", unit: "lb", short: "weight", hint: "Optional" },
];

export function parseVital(raw: string | null | undefined): number | null {
  const n = Number(String(raw ?? "").replace(/,/g, "").trim());
  return String(raw ?? "").trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

/** Which entered values fall outside the normal range. */
export function outOfRange(values: Partial<Record<VitalKey, string>>): { key: VitalKey; label: string; value: number }[] {
  return VITALS.flatMap((v) => {
    const n = parseVital(values[v.key]);
    return n !== null && ((v.min !== undefined && n < v.min) || (v.max !== undefined && n > v.max)) ? [{ key: v.key, label: v.label, value: n }] : [];
  });
}

/** The saved text, or "" if nothing was entered. */
export function vitalsText(values: Partial<Record<VitalKey, string>>): string {
  return VITALS.flatMap((v) => {
    const n = parseVital(values[v.key]);
    if (n === null) return [];
    const num = v.key === "weight" ? n.toLocaleString("en-US") : String(n);
    return [v.unit === "°F" ? `${v.short} ${num}°F` : v.unit === "/min" ? `${v.short} ${num}/min` : `${v.short} ${num} ${v.unit}`];
  }).join(", ");
}
