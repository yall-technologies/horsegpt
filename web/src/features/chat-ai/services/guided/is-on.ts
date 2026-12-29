import "server-only";
import { supabaseService } from "@core/supabase/service";

/** Admin's switch for the guided flow. A switch that can't be read is off. */
export async function guidedOn(): Promise<boolean> {
  const { data } = (await supabaseService()?.from("system_settings").select("value").eq("key", "chat_guided_flow").maybeSingle()) ?? {};
  return data?.value === true;
}
