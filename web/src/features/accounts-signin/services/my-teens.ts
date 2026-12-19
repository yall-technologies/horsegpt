import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";

// Parent screens. Every read of a teen's messages or activity is logged by the database
// (horsegpt_lockbox.guardian_views), and only a linked, approved parent gets rows (HG_NOT_PARENT otherwise).
export type Teen = { user_id: string; member_no: number; display_name: string; joined_at: string };

export async function myTeens() {
  return loadRows<Teen>((await supabaseServer()).rpc("guardian_my_teens"));
}
