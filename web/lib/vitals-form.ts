// Vital signs for the "Temperature, pulse, breathing" record. The numbers are saved in the record's existing
// "result" text, e.g. "Temp 100.2°F, pulse 36 bpm, respiration 16/min, weight 1,150 lb".
// The usual ranges are the ones every vitals screen uses: vitals-spec.ts, or what Admin set.
import { vitalSpec, type VitalRanges } from "./vitals-spec.ts";
import { type NumberRead, WHY_WORDS, readNumber } from "./read-number.ts";
import { cToF, fToC } from "./units.ts";

export type VitalKey = "temp" | "pulse" | "resp" | "weight";

export const VITALS: { key: VitalKey; label: string; unit: string; short: string }[] = [
  { key: "temp", label: "Temperature (°F)", unit: "°F", short: "Temp" },
  { key: "pulse", label: "Pulse (beats per minute)", unit: "bpm", short: "pulse" },
  { key: "resp", label: "Breathing (breaths per minute)", unit: "/min", short: "respiration" },
  { key: "weight", label: "Weight (lb)", unit: "lb", short: "weight" },
];

export function parseVital(raw: string | null | undefined): number | null {
  const n = Number(String(raw ?? "").replace(/,/g, "").trim());
  return String(raw ?? "").trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

/** A number typed into the form now (parseVital above is for text already saved). The temperature may be in °C: under 60 is read that way. */
export function readVital(key: VitalKey, raw: string | null | undefined): NumberRead {
  const { min, max } = vitalSpec(key);
  if (key !== "temp") return readNumber(raw, { min, max });
  const r = readNumber(raw, { min: fToC(min), max });
  if (!r.ok) return r;
  const f = r.value < 60 ? cToF(r.value) : r.value;
  return f < min ? { ok: false, why: "low" } : f > max ? { ok: false, why: "high" } : r;
}
/** What to say under a box: "" while it is empty or fine. */
export function vitalProblem(key: VitalKey, raw: string | null | undefined): string {
  const r = readVital(key, raw);
  return r.ok || r.why === "empty" ? "" : WHY_WORDS[r.why];
}

/** The usual range in words, for under the box. */
export function usualWords(key: VitalKey, ranges?: VitalRanges): string {
  const s = vitalSpec(key, "adult", ranges);
  return s.low == null || s.high == null ? "Optional" : `Usual for a resting adult: ${s.low} to ${s.high}`;
}

/** Which entered values fall outside the usual range. */
export function outOfRange(values: Partial<Record<VitalKey, string>>, ranges?: VitalRanges): { key: VitalKey; label: string; value: number }[] {
  return VITALS.flatMap((v) => {
    const r = readVital(v.key, values[v.key]), s = vitalSpec(v.key, "adult", ranges);
    if (!r.ok) return [];
    const n = r.value, at = v.key === "temp" && n < 60 ? cToF(n) : n;
    return (s.low != null && at < s.low) || (s.high != null && at > s.high) ? [{ key: v.key, label: v.label, value: n }] : [];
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

/** The numbers back out of that text, as they were typed. */
export function vitalsFromText(text: unknown): Partial<Record<VitalKey, number>> {
  const out: Partial<Record<VitalKey, number>> = {};
  if (typeof text !== "string") return out;
  for (const v of VITALS) {
    const n = parseVital(new RegExp(`\\b${v.short} ([\\d,.]*\\d)`, "i").exec(text)?.[1]);
    if (n !== null) out[v.key] = n;
  }
  return out;
}
