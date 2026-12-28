"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/social-core";
import { ask } from "../services/ask";

/** Accept opens the chat; decline puts it away and stops more messages from them. */
export async function answerRequest(form: FormData) {
  const chat = String(form.get("chat") ?? "");
  const yes = form.get("answer") === "accept";
  if (isUuid(chat)) await ask("dm_answer_request", { p_thread: chat, p_accept: yes });
  revalidatePath("/messages", "layout");
  redirect(yes && isUuid(chat) ? `/messages/${chat}` : "/messages?show=requests");
}
