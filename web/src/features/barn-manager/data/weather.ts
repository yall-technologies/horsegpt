import "server-only";
import { liveNumbers } from "@core/policy/live";
import { getSettings } from "@/lib/data/riding";
import { barnWeather } from "@/lib/weather";
import { weatherNotes } from "../domain/weather-notes";
import { barnRows } from "./rows";

export type BarnSky = { place: string; temp: number | null; text: string; notes: string[] } | { place: null };

/** The weather where the horses are: the barn's own first location, else the spot saved in the member's settings. */
export async function barnSky(barn: string, today: string): Promise<BarnSky> {
  const [sites, own, line] = await Promise.all([
    barnRows<{ lat: number | null; lng: number | null; name: string }>("barn_sites", "lat,lng,name", barn, { order: "sort" }), getSettings(),
    liveNumbers(["barn_heat_f", "barn_cold_f", "barn_wind_mph", "barn_rain_percent"]),
  ]);
  const site = sites.rows.find((s) => s.lat !== null && s.lng !== null);
  const at = site ? { lat: Number(site.lat), lng: Number(site.lng), name: site.name } : own.barn ? { lat: own.barn.lat, lng: own.barn.lon, name: own.barn.label } : null;
  const r = at ? await barnWeather(at.lat, at.lng, today) : null;
  if (!at || !r?.ok) return { place: null };
  const { now, tonight } = r.forecast;
  return { place: at.name, temp: now.tempF, text: now.text, notes: weatherNotes({ temp: now.tempF, wind: now.windMph, rain: tonight?.rainPct ?? null, low: tonight?.lowF ?? null }, { heat: line.barn_heat_f, cold: line.barn_cold_f, wind: line.barn_wind_mph, rain: line.barn_rain_percent }) };
}
