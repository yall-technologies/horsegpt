import "server-only";
import { liveText } from "@core/policy/live";
import { parseTypeList } from "../domain/type-list";
import type { ReminderType } from "./item-types";

/** Admin's reminder types. None when the setting can't be read, so the form still works without the list. */
export async function reminderTypes(): Promise<ReminderType[]> {
  try {
    return parseTypeList(await liveText("daysheet_reminder_types"));
  } catch (e) {
    console.error("[today] reminder types:", e instanceof Error ? e.message : e);
    return [];
  }
}
