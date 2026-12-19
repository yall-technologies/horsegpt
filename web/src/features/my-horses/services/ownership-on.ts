import "server-only";
import { supabaseServer } from "@core/supabase/server";

// Whether the Shares screen uses the one ownership table yet (my_horses_shares_on, turned on at the switch-over).
export async function ownershipOn(): Promise<boolean> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.from("feature_switches").select("enabled").eq("key", "my_horses_shares_on").maybeSingle();
    return (data as { enabled: boolean } | null)?.enabled === true;
  } catch {
    return false;
  }
}

