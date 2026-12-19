// For the AI gateway: the member's own model, key opened server-side. Null when they have none (platform pays).
import "server-only";
import { capabilitiesSchema, type OwnModel } from "@core/ai";
import { supabaseService } from "@core/supabase/service";
import { openKey } from "../domain/seal";

export async function loadOwnModel(userId: string): Promise<(OwnModel & { maxContext: number }) | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const { data } = await sb.from("ai_own_keys").select("kind, base_url, model, caps, sealed_key").eq("user_id", userId).maybeSingle();
  if (!data) return null;
  const caps = capabilitiesSchema.parse(data.caps);
  return {
    kind: data.kind, baseUrl: data.base_url ?? undefined, model: data.model, apiKey: openKey(data.sealed_key),
    billing: "byok", label: `byok-${data.kind}`, maxContext: caps.max_context,
  };
}
