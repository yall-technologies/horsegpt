import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { InviteEarning } from "../domain/invite-program";

export async function loadEarnings() {
  const sb = await supabaseServer();
  return loadRows<InviteEarning>(sb.rpc("my_invite_earnings"));
}
