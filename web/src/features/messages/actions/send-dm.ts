"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@core/supabase/server";
import { scrubDm } from "../domain/scrub-dm";

export async function sendDm(form: FormData): Promise<void> {
  const me = await getMe();
  if (!me) return;
  const thread = String(form.get("thread_id") ?? "");
  const raw = String(form.get("body") ?? "");
  const scrubbed = scrubDm(raw);
  const sb = await supabaseServer();
  const { error } = await sb.rpc("barnline_send", { p_thread: thread, p_body: scrubbed.text, p_warned: scrubbed.warned });
  if (error) redirect(`/messages/${encodeURIComponent(thread)}?note=${error.message.includes("youth_rule") ? "youth" : "not-sent"}`);
  revalidatePath(`/messages/${thread}`);
}
