import "server-only";
import { WEEK } from "../config/limits";
import { appSettings } from "./app-settings";

/** What Admin set for the weekly summary screen. */
export async function weekRules() {
  const set = await appSettings();
  return { on: set.text("horse_week_on", "true") === "true", days: set.number("horse_week_days", WEEK.days) };
}
