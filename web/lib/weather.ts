import "server-only";
import { readForecast, type Forecast } from "./weather-core";

// Weather from the US National Weather Service (api.weather.gov): free, no key, US places only.
// Answers are cached on the server (Next's fetch cache): grid lookups for a day, forecasts for 15 minutes,
// so many members at one barn share one call. Place search uses OpenStreetMap's Nominatim (US only, cached a day).
// WEATHER_API_BASE and GEOCODE_API_BASE can point at test stand-ins (scripts/mock-services.mjs);
// WEATHER_CACHE_SECONDS=0 turns the cache off for screenshot runs that switch the stand-in's weather.

const UA = "HorseGPT (support@horsegpt.com)";
const base = () => (process.env.WEATHER_API_BASE || "https://api.weather.gov").replace(/\/$/, "");
const geoBase = () => (process.env.GEOCODE_API_BASE || "https://nominatim.openstreetmap.org").replace(/\/$/, "");

export type WeatherResult =
  | { ok: true; forecast: Forecast }
  | { ok: false; reason: "not_us" | "down" };

async function getJson(url: string, revalidate: number): Promise<{ status: number; body: unknown }> {
  const r = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/geo+json, application/json" },
    next: { revalidate: process.env.WEATHER_CACHE_SECONDS ? Math.max(0, Number(process.env.WEATHER_CACHE_SECONDS) || 0) : revalidate },
    signal: AbortSignal.timeout(8000),
  });
  let body: unknown = null;
  try { body = await r.json(); } catch { body = null; }
  return { status: r.status, body };
}

/** Now and the next 3 days at a point. Never throws: a bad answer is "down", a place outside the US is "not_us". */
export async function barnWeather(lat: number, lon: number, today: string, maxDays = 3): Promise<WeatherResult> {
  try {
    const pt = await getJson(`${base()}/points/${lat.toFixed(4)},${lon.toFixed(4)}`, 86400);
    if (pt.status === 404) return { ok: false, reason: "not_us" };
    const props = (pt.body as { properties?: { forecast?: string; forecastHourly?: string } })?.properties;
    if (pt.status !== 200 || !props?.forecast || !props.forecastHourly) return { ok: false, reason: "down" };
    // Follow only links on the same weather service.
    const same = (u: string) => u.startsWith(base()) || u.startsWith("https://api.weather.gov/");
    if (!same(props.forecast) || !same(props.forecastHourly)) return { ok: false, reason: "down" };
    const fix = (u: string) => u.replace("https://api.weather.gov", base());
    const [daily, hourly] = await Promise.all([getJson(fix(props.forecast), 900), getJson(fix(props.forecastHourly), 900)]);
    if (daily.status !== 200 || hourly.status !== 200) return { ok: false, reason: "down" };
    const forecast = readForecast(pt.body, daily.body, hourly.body, today, maxDays);
    if (forecast.now.tempF == null && forecast.days.length === 0) return { ok: false, reason: "down" };
    return { ok: true, forecast };
  } catch (e) {
    console.error("[weather]", e instanceof Error ? e.message : e);
    return { ok: false, reason: "down" };
  }
}

/** A US ZIP code or town to a point. null when nothing matched; throws only when the search service is down. */
export async function findPlace(q: string): Promise<{ label: string; lat: number; lon: number } | null> {
  const query = q.trim().slice(0, 120);
  if (!query) return null;
  const zip = /^\d{5}$/.test(query);
  const params = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "us", addressdetails: "1", ...(zip ? { postalcode: query } : { q: query }) });
  const r = await getJson(`${geoBase()}/search?${params}`, 86400);
  if (r.status !== 200) throw new Error(`place search ${r.status}`);
  const hit = Array.isArray(r.body) ? (r.body[0] as { lat?: string; lon?: string; display_name?: string; address?: Record<string, string> } | undefined) : undefined;
  if (!hit?.lat || !hit.lon) return null;
  const a = hit.address ?? {};
  const town = a.city || a.town || a.village || a.hamlet || a.county;
  const label = zip ? `${query}${town ? ` (${town}${a.state ? `, ${a.state}` : ""})` : ""}` : town ? `${town}${a.state ? `, ${a.state}` : ""}` : (hit.display_name ?? query).split(",").slice(0, 2).join(",");
  return { label: label.slice(0, 120), lat: Number(hit.lat), lon: Number(hit.lon) };
}

export type WeatherAlert = { id: string; event: string; severe: boolean; headline: string; area: string; until: string | null; advice: string | null };
type AlertBody = { features?: { id?: string; properties?: { event?: string; severity?: string; status?: string; headline?: string; areaDesc?: string; ends?: string | null; expires?: string | null; instruction?: string | null } }[] };
const ALERT_CACHE_SECONDS = 300;
const SEVERE = ["Severe", "Extreme"];

/** Watches and warnings in one US state right now, the worst first. Null when the weather service didn't answer. */
export async function weatherAlerts(state: string): Promise<WeatherAlert[] | null> {
  try {
    const r = await getJson(`${base()}/alerts/active?area=${encodeURIComponent(state.toUpperCase())}`, ALERT_CACHE_SECONDS);
    if (r.status !== 200) return null;
    const list = ((r.body as AlertBody | null)?.features ?? []).flatMap(({ id, properties: p }) => (p?.event && (p.status ?? "Actual") === "Actual"
      ? [{ id: id ?? p.event, event: p.event, severe: SEVERE.includes(p.severity ?? ""), headline: p.headline ?? p.event, area: p.areaDesc ?? "", until: p.ends ?? p.expires ?? null, advice: p.instruction ?? null }] : []));
    return list.sort((a, b) => Number(b.severe) - Number(a.severe));
  } catch (e) {
    console.error("[weather alerts]", e instanceof Error ? e.message : e);
    return null;
  }
}
