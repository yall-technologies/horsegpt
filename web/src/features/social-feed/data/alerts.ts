import "server-only";
import { cache } from "react";
import { alertsForStates, memberState } from "@/lib/data/health";
import { statesNear } from "@/lib/outbreak";
import { weatherAlerts } from "@/lib/weather";

const DAYS = 30;
/** Weather warnings in my state and horse disease reports in it and the states next to it. */
export const alertsNearMe = cache(async () => {
  const state = await memberState();
  if (!state) return { state: null, weather: [], disease: [], weatherDown: false };
  const [weather, disease] = await Promise.all([weatherAlerts(state), alertsForStates(statesNear(state), DAYS)]);
  return { state, weather: weather ?? [], disease: disease.rows, weatherDown: weather === null };
});
