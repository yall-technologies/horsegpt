import "server-only";
import { readAlerts, type OfficialAlert } from "../domain/official-alerts";

// The National Weather Service's own warnings for a point. Never throws: null means it didn't answer, which is not the same as no warnings.
const base = () => (process.env.WEATHER_API_BASE || "https://api.weather.gov").replace(/\/$/, "");
const USER_AGENT = "HorseGPT (support@horsegpt.com)";
const CACHE_SECONDS = 300, TIMEOUT_MS = 8000, PLACES = 4;

export async function officialAlerts(lat: number, lng: number): Promise<OfficialAlert[] | null> {
  try {
    const r = await fetch(`${base()}/alerts/active?point=${lat.toFixed(PLACES)},${lng.toFixed(PLACES)}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/geo+json" }, next: { revalidate: CACHE_SECONDS }, signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return r.ok ? readAlerts(await r.json()) : null;
  } catch (e) {
    console.error("[travel] officialAlerts:", e instanceof Error ? e.message : e);
    return null;
  }
}
