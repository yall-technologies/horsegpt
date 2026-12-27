import "server-only";
import { liveText, type TextSetting } from "@core/policy/live";
import { findPlace } from "@/lib/weather";
import { BREEDS, DISCIPLINES, type Point } from "@/lib/market/core";

// What the browse and wanted screens offer to pick from, and where a typed place is.

async function list(key: TextSetting, fallback: readonly string[]): Promise<string[]> {
  try {
    const words = (await liveText(key)).split(";").map((w) => w.trim()).filter(Boolean);
    return words.length ? [...new Set(words)] : [...fallback];
  } catch {
    return [...fallback];
  }
}

export type PickLists = { breeds: string[]; disciplines: string[] };
export async function pickLists(): Promise<PickLists> {
  const [breeds, disciplines] = await Promise.all([list("market_breeds", BREEDS), list("market_disciplines", DISCIPLINES)]);
  return { breeds, disciplines };
}

export type Place = { point: Point | null; problem: "" | "unknown" | "down" };
/** The point for a typed town or ZIP. No place typed: no point and no problem. */
export async function placePoint(near: string): Promise<Place> {
  if (!near) return { point: null, problem: "" };
  try {
    const hit = await findPlace(near);
    return hit ? { point: { lat: hit.lat, lng: hit.lon }, problem: "" } : { point: null, problem: "unknown" };
  } catch {
    return { point: null, problem: "down" };
  }
}
