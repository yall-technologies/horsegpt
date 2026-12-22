"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SyncOutboxResult = { ok: boolean; error?: string };

export async function syncOutboxAction(clientKey: string, payload: string): Promise<SyncOutboxResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const key = clientKey.trim();
  const note = payload.trim();
  if (!key || !note) return { ok: false, error: "Enter a feed note before syncing." };
  const sb = await supabaseServer();
  const existing = await sb
    .from("barnboss_outbox")
    .select("id")
    .eq("owner_id", me.userId)
    .eq("client_key", key)
    .maybeSingle();
  if (existing.error) return { ok: false, error: existing.error.message };
  if (existing.data) {
    revalidatePath("/barn/board");
    return { ok: true };
  }
  const { error } = await sb.from("barnboss_outbox").insert({
    owner_id: me.userId,
    client_key: key,
    payload_json: { note },
    status: "sent",
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/barn/board");
  return { ok: true };
}
