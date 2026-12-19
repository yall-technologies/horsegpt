import "server-only";
import { supabaseServer } from "@core/supabase/server";

// One of Messages' switches (feature_switches, flipped in Admin Studio, logged): messages_app_on pauses the screens;
// messages_ai_tool_on takes "Send a message" out of HorseGPT chat. A missing row or a failed read counts as on: a switch
// only ever pauses, it never hides data.
export async function switchOn(key: "messages_app_on" | "messages_ai_tool_on"): Promise<boolean> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("feature_switches").select("enabled").eq("key", key).maybeSingle();
    return (data as { enabled: boolean } | null)?.enabled ?? true;
  } catch {
    return true;
  }
}
