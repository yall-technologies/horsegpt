import "server-only";
import { supabaseService } from "@core/supabase/service";

/**
 * Why partner calls may not run right now, or null when they may. Read fresh every time, so a switch works at once.
 * Partner calls have no signed-in member, so the member switch reader can't answer for them. A failed read counts as a stop.
 */
export async function partnerStop(keyId?: string): Promise<"ai" | "partners" | "key" | null> {
  const sb = supabaseService();
  if (!sb) return "partners";
  const [flags, key] = await Promise.all([
    sb.from("feature_flags").select("key, enabled").in("key", ["stop_ai", "partner_api_on"]),
    keyId ? sb.from("public_api_keys").select("enabled").eq("id", keyId).maybeSingle() : null,
  ]);
  const on = (name: string) => (flags.data as { key: string; enabled: boolean }[] | null)?.some((f) => f.key === name && f.enabled) ?? false;
  if (flags.error || !on("partner_api_on")) return "partners";
  if (on("stop_ai")) return "ai";
  return key && !(key.data as { enabled: boolean } | null)?.enabled ? "key" : null;
}
