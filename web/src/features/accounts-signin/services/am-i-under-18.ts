import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";

/** For choosing what to show only. The database decides what a minor may do. */
export async function amIUnder18(): Promise<boolean> {
  const me = await getMe();
  if (!me) return false;
  const { data } = await (await supabaseServer()).from("accounts").select("age_group,is_18_plus").eq("user_id", me.userId).maybeSingle();
  return data?.age_group === "13_17" || data?.is_18_plus === false;
}
