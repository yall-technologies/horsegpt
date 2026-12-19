import "server-only";
import { supabaseServer } from "@core/supabase/server";

// Who I am on the live channel: my user id and the name others see (horsegpt.safe_name). Null when signed out.
export async function myIdentity(): Promise<{ id: string; name: string } | null> {
  try {
    const sb = await supabaseServer();
    const { data } = await sb.auth.getUser();
    if (!data.user) return null;
    const { data: name } = await sb.rpc("safe_name", { p_user: data.user.id });
    return { id: data.user.id, name: typeof name === "string" && name ? name : "Member" };
  } catch {
    return null;
  }
}
