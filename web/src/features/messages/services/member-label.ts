import "server-only";
import { supabaseServer } from "@core/supabase/server";

export async function memberLabel(userId: string): Promise<string> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("display_name_safe", { p_user: userId });
  return typeof data === "string" && data.trim() ? data : "Member";
}
