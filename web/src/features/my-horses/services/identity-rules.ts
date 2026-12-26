import "server-only";
import { IDENTITY } from "../config/limits";
import { kindList } from "../domain/milestone";
import { appSettings } from "./app-settings";

/** What Admin set for ID photos, colors and papers. */
export async function identityRules() {
  const set = await appSettings();
  return { markKinds: kindList(set.text("horse_mark_kinds", IDENTITY.markKinds)), marksMax: set.number("horse_id_marks_max", IDENTITY.marksMax),
    colors: kindList(set.text("horse_colors", IDENTITY.colors)), paperSoonDays: set.number("horse_paper_soon_days", IDENTITY.paperSoonDays) };
}
