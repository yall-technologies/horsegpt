import "server-only";
import { FINDING } from "../config/limits";
import { appSettings } from "./app-settings";

/** What Admin set for searching and adding many horses. */
export async function findRules() {
  const set = await appSettings();
  return { bulkMax: set.number("horse_bulk_add_max", FINDING.bulkMax), searchOn: set.text("horse_search_on", "true") === "true" };
}
