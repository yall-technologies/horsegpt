"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { supabaseServer } from "@core/supabase/server";
import { UUID } from "../domain/chat-actions-shared";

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
