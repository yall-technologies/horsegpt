import "server-only";
import { averageFix, type Fix, type Reading } from "../domain/average-fix";
import type { RideRules } from "../domain/ride-rules";

const READINGS_CHARS = 20_000;

/** The GPS readings the phone collected, averaged here. null when there aren't enough good ones. */
export function readFix(f: FormData, rules: RideRules): Fix | null {
  try {
    const list = JSON.parse(String(f.get("readings") ?? "").slice(0, READINGS_CHARS)) as Reading[];
    if (!Array.isArray(list)) return null;
    return averageFix(list.filter((r) => r && typeof r.lat === "number" && typeof r.lng === "number" && typeof r.acc === "number"), { samples: rules.markerSamples, ignoreM: rules.gpsIgnoreM });
  } catch { return null; }
}

export const NO_FIX = "Your phone didn't give a good enough GPS position. Stand outside, wait a moment and try again. Nothing was saved.";
