"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export async function syncOutboxAction(clientKey: string, payload: string) {
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  await sb.from("barnboss_outbox").insert({
    owner_id: me.userId, client_key: clientKey, payload_json: { note: payload }, status: "sent",
  });
  revalidatePath("/barn/board");
}
