import "server-only";
import { STORY } from "../config/limits";
import { kindList } from "../domain/milestone";
import { appSettings } from "./app-settings";

export type StoryRules = { kinds: string[]; birthdayDays: number; rows: number; quiet: boolean };

/** What Admin set for the horse story. */
export async function storyRules(): Promise<StoryRules> {
  const set = await appSettings();
  return { kinds: kindList(set.text("horse_milestone_kinds", STORY.kinds)), birthdayDays: set.number("horse_birthday_days_ahead", STORY.birthdayDays), rows: set.number("horse_story_rows", STORY.rows), quiet: set.text("horse_died_stops_reminders", "true") === "true" };
}
