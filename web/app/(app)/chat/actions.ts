"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

// Deletes one of the member's own chats (the database function only touches their own).
// When the open chat is deleted, go back to a new chat; otherwise stay where you are.
export async function deleteChat(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const sb = await supabaseServer();
  await sb.rpc("chat_delete", { p_conversation: id });
  revalidatePath("/", "layout");
  if (form.get("current") === "1") redirect("/chat");
}

export type RenameState = { error?: string; ok?: boolean };

export async function renameChat(_: RenameState, form: FormData): Promise<RenameState> {
  const id = String(form.get("id") ?? "");
  const title = String(form.get("title") ?? "").trim();
  if (!UUID.test(id)) return { error: "That chat wasn't found." };
  if (!title) return { error: "Type a name for this chat." };
  if (title.length > 120) return { error: "Chat names can be up to 120 letters." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("chat_rename", { p_conversation: id, p_title: title });
  if (error) return { error: "The new name didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}
