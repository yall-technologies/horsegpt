import "server-only";
import { findPlace } from "@/lib/weather";
import { US_STATES } from "@core/config/states";

/** Where a county is on the map, so members can see how far away a sick horse was reported. Null when it can't be found. */
export async function countySpot(county: string | null, state: string): Promise<{ lat: number; lng: number } | null> {
  const name = US_STATES.find(([code]) => code === state)?.[1];
  if (!county || !name) return null;
  try {
    const spot = await findPlace(`${county.replace(/ (county|parish)$/i, "")} ${state === "LA" ? "Parish" : "County"}, ${name}`);
    return spot && { lat: spot.lat, lng: spot.lon };
  } catch { return null; }
}
