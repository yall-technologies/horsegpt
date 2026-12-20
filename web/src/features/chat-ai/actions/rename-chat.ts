"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { UUID } from "../domain/chat-actions-shared";

const BARE_120 = 120;
export type RenameState = { error?: string; ok?: boolean };


export async function renameChat(_: RenameState, form: FormData): Promise<RenameState> {
  const id = String(form.get("id") ?? "");
  const title = String(form.get("title") ?? "").trim();
  if (!UUID.test(id)) return { error: "That chat wasn't found." };
  if (!title) return { error: "Type a name for this chat." };
  if (title.length > BARE_120) return { error: "Chat names can be up to 120 letters." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("chat_rename", { p_conversation: id, p_title: title });
  if (error) return { error: "The new name didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}
