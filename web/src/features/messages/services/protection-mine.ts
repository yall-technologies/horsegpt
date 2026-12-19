import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { switchOn } from "./switch-on";

// My own protection choices for Messages settings: tighter protection (off by default) and the devices that hold a
// sealed-chat key (horsegpt.dm_protection_get, sealed_keys_mine). null when Admin turned the piece off.
export type MyProtection = { tight: boolean | null; devices: { id: string; label: string | null; since: string }[] | null };

export async function protectionMine(): Promise<MyProtection> {
  const [tightOn, sealedOn] = await Promise.all([switchOn("messages_tight_protection_on"), switchOn("messages_sealed_chats_on")]);
  const sb = await supabaseServer();
  const [t, d] = await Promise.all([
    tightOn ? sb.rpc("dm_protection_get") : null,
    sealedOn ? loadRows<{ id: string; device_label: string | null; created_at: string }>(sb.rpc("sealed_keys_mine")) : null,
  ]);
  return { tight: t ? Boolean(t.data) : null, devices: d ? d.rows.map((r) => ({ id: r.id, label: r.device_label, since: r.created_at })) : null };
}
