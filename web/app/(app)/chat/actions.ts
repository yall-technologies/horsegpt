"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export async function deleteChat(form: FormData) {
  const id = String(form.get("id") ?? "");
  const sb = await supabaseServer();
  await sb.rpc("chat_delete", { p_conversation: id });
  redirect("/chat");
}
