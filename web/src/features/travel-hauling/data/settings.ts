import "server-only";
import { liveNumbers, liveText } from "@core/policy/live";
import type { RoutePace } from "../domain/route";
import type { HaulLines } from "../domain/haul-weather";

export async function routePace(): Promise<RoutePace> {
  const v = await liveNumbers(["travel_road_percent", "travel_speed_mph", "travel_rest_hours", "travel_rest_minutes", "travel_day_hours"]);
  return { roadPercent: v.travel_road_percent, speedMph: v.travel_speed_mph, restHours: v.travel_rest_hours, restMinutes: v.travel_rest_minutes, dayHours: v.travel_day_hours };
}
export async function haulLines(): Promise<HaulLines> {
  const v = await liveNumbers(["travel_heat_index_f", "travel_cold_f", "travel_rain_percent"]);
  return { heatF: v.travel_heat_index_f, coldF: v.travel_cold_f, rainPercent: v.travel_rain_percent };
}
const DAYS_IN_YEAR = 365, MONTHS = 12;
/** The general rule used for a state that has no checked rule here. */
export async function generalPaperDays(): Promise<{ coggins: number; certificate: number }> {
  const v = await liveNumbers(["travel_coggins_months", "travel_certificate_days"]);
  return { coggins: Math.round((v.travel_coggins_months * DAYS_IN_YEAR) / MONTHS), certificate: v.travel_certificate_days };
}
export async function starterPackingList(): Promise<string[]> {
  return (await liveText("travel_packing_list")).split(";").map((s) => s.trim()).filter(Boolean);
}
