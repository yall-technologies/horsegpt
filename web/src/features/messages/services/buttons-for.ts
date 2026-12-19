import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { ButtonKind, ChatButton } from "../domain/button";

// The buttons of the messages on screen (horsegpt.dm_buttons_for: only messages I may read), in order.
export async function buttonsFor(ids: string[]): Promise<Map<string, ChatButton[]>> {
  const out = new Map<string, ChatButton[]>();
  if (ids.length === 0) return out;
  const sb = await supabaseServer();
  const r = await loadRows<{ message_id: string; kind: ButtonKind; label: string; target_app: string; target_path: string }>(sb.rpc("dm_buttons_for", { p_ids: ids }));
  for (const b of r.rows) out.set(b.message_id, [...(out.get(b.message_id) ?? []), { kind: b.kind, label: b.label, app: b.target_app, path: b.target_path }]);
  return out;
}
