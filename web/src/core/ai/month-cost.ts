import "server-only";
import { supabaseService } from "@core/supabase/service";
import { capUsd } from "./cost";

// This month's AI cost against the monthly setting (moved here unchanged from lib/ai-usage.ts; the chat route
// reads it). paused = true stops new chat answers.
export type CapState = { paused: boolean; spent: number; cap: number };

export async function monthlyCap(): Promise<CapState> {
  const sb = supabaseService();
  if (!sb) return { paused: false, spent: 0, cap: capUsd(null) };
  const [{ data: sw }, { data: spent, error }] = await Promise.all([
    sb.from("feature_switches").select("value,enabled").eq("key", "ai_monthly_cap_usd").maybeSingle(),
    sb.rpc("svc_ai_month_cost"),
  ]);
  const cap = capUsd(sw?.enabled ? sw.value : null);
  if (error) { console.error("ai month cost", error.message); return { paused: false, spent: 0, cap }; }
  const total = Number(spent ?? 0);
  return { paused: total >= cap, spent: total, cap };
}
