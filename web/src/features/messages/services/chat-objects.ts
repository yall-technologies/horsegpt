import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isChatObject, type ChatObject } from "../domain/chat-object";

// The polls, checklists and event cards among one screen of messages (horsegpt.dm_objects_for). A failed read shows
// the messages as plain text.
export async function chatObjects(ids: string[]): Promise<Map<string, ChatObject>> {
  if (ids.length === 0) return new Map();
  try {
    const sb = await supabaseServer();
    const { data } = await sb.rpc("dm_objects_for", { p_ids: ids });
    const out = new Map<string, ChatObject>();
    for (const r of (data ?? []) as { message_id: string; object: unknown }[]) if (isChatObject(r.object)) out.set(r.message_id, r.object);
    return out;
  } catch {
    return new Map();
  }
}
