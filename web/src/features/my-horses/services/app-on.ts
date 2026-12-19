import "server-only";
import { supabaseServer } from "@core/supabase/server";

// The app's on/off switch (feature_switches.my_horses_app_on, flipped in Admin Studio, logged). A missing row or a failed read
// counts as on: the switch only ever pauses screens, it never hides data.
export async function appOn(): Promise<boolean> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("feature_switches").select("enabled").eq("key", "my_horses_app_on").maybeSingle();
    return (data as { enabled: boolean } | null)?.enabled ?? true;
  } catch {
    return true;
  }
}
