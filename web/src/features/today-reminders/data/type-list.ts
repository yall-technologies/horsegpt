import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { parseTypeList } from "../domain/type-list";
import type { ReminderType } from "./item-types";

/** Admin's reminder types. None when the setting can't be read, so the form still works without the list. */
export async function reminderTypes(): Promise<ReminderType[]> {
  try {
    const sb = supabaseService() ?? (await supabaseServer());
    const { data, error } = await sb.from("system_settings").select("value").eq("key", "daysheet_reminder_types").maybeSingle();
    if (error || data == null) return [];
    const value = (data as { value: unknown }).value;
    return parseTypeList(typeof value === "string" ? value : "");
  } catch (e) {
    console.error("[today] reminder types:", e instanceof Error ? e.message : e);
    return [];
  }
}
