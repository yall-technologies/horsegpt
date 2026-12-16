import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRows } from "./safe";

export type PlanKey = "free" | "starter" | "plus" | "pro" | "max" | "business";

// NEW (backend thread): horsegpt.my_plan() -> text ('free' | 'starter' | 'plus' | 'pro' | 'max' | 'business').
// Until it exists everyone is on Free. Payments are not open: no card fields anywhere.
export async function getMyPlan(): Promise<PlanKey> {
  const sb = await supabaseServer();
  const res = await loadRows<string>(sb.rpc("my_plan"));
  const v = res.rows[0];
  return (["free", "starter", "plus", "pro", "max", "business"] as const).find((k) => k === v) ?? "free";
}
