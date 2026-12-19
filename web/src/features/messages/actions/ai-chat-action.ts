"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "../domain/is-uuid";
import { aiChatTool } from "../services/ai-chat-tool";

// Turn Catch me up on or off for me, or mark a chat No AI (for everyone in it).
export async function aiChatAction(form: FormData) {
  const thread = String(form.get("thread") ?? "");
  const on = form.get("on") === "1";
  if (form.get("tool") === "no_ai") {
    if (!isUuid(thread)) return;
    await aiChatTool("no_ai", on, thread);
  } else {
    await aiChatTool("summaries", on);
  }
  if (isUuid(thread)) revalidatePath(`/messages/${thread}`);
  revalidatePath("/messages/settings");
}
