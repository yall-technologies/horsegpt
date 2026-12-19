import "server-only";
import { supabaseService } from "@core/supabase/service";
import { parseMinutes } from "../domain/location";

// How long live location can run, from Admin (messages_live_location_choices). A failed read offers pins only.
export async function liveLocationChoices(): Promise<number[]> {
  try {
    const sb = supabaseService();
    if (!sb) return [];
    const { data } = await sb.from("system_settings").select("value").eq("key", "messages_live_location_choices").maybeSingle();
    return parseMinutes((data as { value: unknown } | null)?.value);
  } catch {
    return [];
  }
}
