import "server-only";
import { todayIn } from "@/lib/care-dates";
import { getSettings } from "@/lib/data/riding";
import { barnWeather } from "@/lib/weather";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { workDays } from "../domain/grass";
import type { Field } from "./rows";
import { loadRules } from "./load-rules";

type Spot = Pick<Field, "id" | "name" | "lat" | "lng">;
/** The forecast at a drawn field, or at the barn in settings, read as spraying and cutting days. */
export async function loadSky(field: string | undefined) {
  const [{ sb }, tz, rules, s] = await Promise.all([db(), getTz(), loadRules(), getSettings()]);
  const today = todayIn(tz);
  const spots = (await loadRows<Spot>(sb.from("hayfield_fields").select("id,name,lat,lng").eq("status", "active").not("lat", "is", null).order("name").limit(LIST.fields))).rows;
  const spot = spots.find((x) => x.id === field) ?? spots[0];
  const at = spot ? { label: spot.name, lat: Number(spot.lat), lon: Number(spot.lng) } : s.barn;
  if (!at) return { spots, at: null, sky: null, days: [], rules: rules.work, today };
  const sky = await barnWeather(at.lat, at.lon, today, LIST.forecast);
  const days = sky.ok ? workDays(sky.forecast.days, rules.work).map((w, i) => ({ ...w, sky: sky.forecast.days[i]! })) : [];
  return { spots, at: { label: at.label, id: spot?.id ?? "" }, sky, days, rules: rules.work, today };
}
