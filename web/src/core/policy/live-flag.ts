import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { SWITCHES } from "./switches";

export type SwitchKey = keyof typeof SWITCHES;

const FLAG_CACHE_MS = 15_000;
const cache = new Map<string, { at: number; enabled: boolean }>();

/** Fail-closed server read of one horsegpt.feature_flags row (works with nobody signed in: proxy.ts, robots.ts, sitemap.ts). */
export async function readLiveFlag(key: SwitchKey): Promise<boolean> {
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
