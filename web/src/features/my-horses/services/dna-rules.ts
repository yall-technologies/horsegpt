import "server-only";
import { DNA } from "../config/limits";
import { kindList } from "../domain/milestone";
import { appSettings } from "./app-settings";

/** What Admin set for DNA tests, record suggestions and program deadlines. */
export async function dnaRules() {
  const set = await appSettings();
  return { kinds: kindList(set.text("horse_dna_kinds", DNA.kinds)), labs: kindList(set.text("horse_dna_labs", DNA.labs)), shownFirst: set.text("horse_dna_shown_first", "false") === "true",
    least: set.number("horse_record_least", DNA.least), deadlineDays: set.number("horse_deadline_days", DNA.deadlineDays) };
}
