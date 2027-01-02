import type { FootLog } from "./laminitis.ts";

/** A saved daily foot check, or null when the record is something else. */
const PULSES = ["normal", "strong", "bounding"], HEATS = ["normal", "warm", "hot"];
export function toFootLog(d: Record<string, unknown> | null | undefined): FootLog | null {
  if (!d || d.tool !== "foot_log" || !d.feet || typeof d.feet !== "object") return null;
  const out: FootLog = {};
  for (const k of ["lf", "rf", "lh", "rh"] as const) {
    const f = (d.feet as Record<string, { pulse?: unknown; heat?: unknown } | undefined>)[k];
    if (!f) continue;
    const pulse = PULSES.includes(String(f.pulse)) ? (f.pulse as "normal" | "strong" | "bounding") : undefined;
    const heat = HEATS.includes(String(f.heat)) ? (f.heat as "normal" | "warm" | "hot") : undefined;
    if (pulse || heat) out[k] = { pulse, heat };
  }
  return Object.keys(out).length ? out : null;
}
