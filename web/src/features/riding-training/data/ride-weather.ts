import "server-only";
import { barnWeather } from "@/lib/weather";
import { MS_PER_MINUTE } from "@core/config/units";
import { MPS_TO_MPH } from "../domain/ride-core";
import type { Pt } from "../domain/ride-core";
import type { RideWeather } from "./rides";

const FRESH_MINUTES = 90;
const F_FREEZING = 32;
const F_PER_C = 1.8;
const TENTHS = 10;
const tenth = (n: number) => Math.round(n * TENTHS) / TENTHS;

/** The weather where a ride just ended. Null when it ended a while ago, or the weather service has no answer: never guessed. */
export async function weatherAt(last: Pt | undefined, today: string): Promise<RideWeather | null> {
  if (!last || Date.now() - last[2] > FRESH_MINUTES * MS_PER_MINUTE) return null;
  // About a kilometre is close enough for weather, so the exact place never leaves the app.
  const near = (n: number) => Math.round(n * 100) / 100;
  const w = await barnWeather(near(last[1]), near(last[0]), today, 1);
  if (!w.ok || w.forecast.now.tempF === null) return null;
  const { tempF, windMph, text } = w.forecast.now;
  return { temp_c: tenth((tempF - F_FREEZING) / F_PER_C), wind_mps: tenth((windMph ?? 0) / MPS_TO_MPH), words: text };
}
