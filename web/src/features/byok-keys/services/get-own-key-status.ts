// What the member's settings screen may know: has_key and last4, never the key.
import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { OwnKeyStatus, OwnKind } from "../domain/own-key-form";

export async function getOwnKeyStatus(): Promise<OwnKeyStatus> {
  const me = await getMe();
  if (!me) return { hasKey: false };
  const sb = await supabaseServer();
  const { data } = await sb.from("ai_own_keys").select("kind, base_url, model, last4").eq("user_id", me.userId).maybeSingle();
  if (!data) return { hasKey: false };
  return { hasKey: true, kind: data.kind as OwnKind, baseUrl: data.base_url, model: data.model, last4: data.last4 };
}
