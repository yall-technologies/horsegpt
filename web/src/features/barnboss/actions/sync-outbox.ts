"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SyncOutboxResult = { ok: boolean; error?: string };

export async function syncOutboxAction(clientKey: string, payload: string): Promise<SyncOutboxResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const sb = await supabaseServer();
  const { error } = await sb.from("barnboss_outbox").insert({
    owner_id: me.userId, client_key: clientKey, payload_json: { note: payload }, status: "sent",
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/barn/board");
  return { ok: true };
}
