"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { toChannel } from "../config/invites";

/** Record how a member sent their invite link (copy, text, email, share). */
export async function markSent(id: string, channel: string) {
  const sb = await supabaseServer();
  await sb.rpc("mark_invite_sent", { p_id: id, p_channel: toChannel(channel, "other") });
  revalidatePath("/invite");
}
