import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { PublicJwk } from "../domain/sealed-crypto";

// What the bubbles on screen need for View once (opened or not, by whom) and sealed chats (the locked boxes and the
// device keys of the two people). Only messages and chats I may read (horsegpt.dm_view_once_state, dm_sealed_boxes,
// dm_sealed_keys).
export type ViewOnce = { video: boolean; mine: boolean; opened: boolean; openedCount: number };
export type ChatKey = { id: string; userId: string; mine: boolean; jwk: PublicJwk };
export type ProtectExtras = { viewOnce: Map<string, ViewOnce>; boxes: Map<string, string>; keys: ChatKey[] };

export async function protectExtras(thread: string, ids: string[], sealed: boolean): Promise<ProtectExtras> {
  const sb = await supabaseServer();
  const [v, b, k] = await Promise.all([
    ids.length ? loadRows<{ message_id: string; video: boolean; mine: boolean; opened: boolean; opened_count: number }>(sb.rpc("dm_view_once_state", { p_ids: ids })) : null,
    sealed && ids.length ? loadRows<{ message_id: string; box: string }>(sb.rpc("dm_sealed_boxes", { p_ids: ids })) : null,
    sealed ? loadRows<{ key_id: string; user_id: string; mine: boolean; public_jwk: PublicJwk }>(sb.rpc("dm_sealed_keys", { p_thread: thread })) : null,
  ]);
  return {
    viewOnce: new Map((v?.rows ?? []).map((r) => [r.message_id, { video: r.video, mine: r.mine, opened: r.opened, openedCount: r.opened_count }])),
    boxes: new Map((b?.rows ?? []).map((r) => [r.message_id, r.box])),
    keys: (k?.rows ?? []).map((r) => ({ id: r.key_id, userId: r.user_id, mine: r.mine, jwk: r.public_jwk })),
  };
}
