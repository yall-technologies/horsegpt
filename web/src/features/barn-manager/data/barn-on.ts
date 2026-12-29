import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import type { BarnSwitch } from "../domain/screens";

export type { BarnSwitch };

const FLAG_CACHE_MS = 15_000;
const cache = new Map<string, { at: number; enabled: boolean }>();

/** Is Barn on? Admin's app_barn_manager switch. Missing or off keeps the app closed. */
export const barnOn = () => readLiveFlag("app_barn_manager");
export const OFF_NOTE = "Barn is switched off right now. Everything you saved is kept.";

/** Fail-closed read of one Barn part switch. Missing or not true keeps that part closed. */
export async function barnFlag(key: BarnSwitch): Promise<boolean> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < FLAG_CACHE_MS) return hit.enabled;
  const sb = supabaseService();
  if (!sb) return false;
  try {
    const { data, error } = await sb.from("feature_flags").select("enabled").eq("key", key).maybeSingle();
    if (error || !data) return false;
    const enabled = (data as { enabled?: unknown }).enabled === true;
    cache.set(key, { at: Date.now(), enabled });
    return enabled;
  } catch {
    return false;
  }
}
