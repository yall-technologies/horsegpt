import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "@/lib/data/safe";

export type TeenActivity = { kind: "follows" | "followed_by" | "post" | "group_message" | "direct_message"; at: string; ref: string | null; detail: string | null };

export async function teenActivity(teen: string) {
  return loadRows<TeenActivity>((await supabaseServer()).rpc("guardian_teen_activity", { p_teen: teen, p_limit: 200 }));
}
