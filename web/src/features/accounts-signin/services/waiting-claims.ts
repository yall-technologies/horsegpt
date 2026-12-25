import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";

/** The pages this member has asked for and staff haven't decided yet. */
export async function waitingClaims(): Promise<Set<string>> {
  const me = await getMe();
  if (!me) return new Set();
  const sb = await supabaseServer();
  const { data } = await sb.from("link_claims").select("thing_uuid").eq("claimant", me.userId).eq("status", "pending");
  return new Set((data ?? []).map((r) => r.thing_uuid as string));
}
