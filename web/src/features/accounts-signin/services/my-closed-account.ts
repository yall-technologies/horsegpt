import "server-only";
import { supabaseServer } from "@/lib/supabase/server";

// The signed-in person's own account row when it is closed (getMe() returns null for closed accounts).
export async function myClosedAccount(): Promise<{ firstName: string; reactivateUntil: string | null } | null> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data } = await sb.from("accounts").select("first_name,status,reactivate_until").eq("user_id", auth.user.id).maybeSingle();
  if (!data || data.status !== "closed") return null;
  return { firstName: data.first_name, reactivateUntil: data.reactivate_until };
}
