import "server-only";
import { supabaseService } from "@core/supabase/service";

/** The Admin settings for invite credit. null when they can't be read: then no invite is kept, never a made-up number. */
export async function attributionRules(): Promise<{ days: number; touch: string } | null> {
  const { data } = (await supabaseService()?.from("system_settings").select("key, value").in("key", ["attribution_window_days", "attribution_first_or_last"])) ?? {};
  const value = new Map((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
  const days = value.get("attribution_window_days"), touch = value.get("attribution_first_or_last");
  return typeof days === "number" && days > 0 && typeof touch === "string" ? { days, touch } : null;
}
