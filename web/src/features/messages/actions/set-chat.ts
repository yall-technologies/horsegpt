"use server";
import { revalidatePath } from "next/cache";
import type { ChatChoice, Result } from "../domain/types";
import { ask } from "../services/ask";

export async function setChat(chat: string, what: ChatChoice, value: string): Promise<Result> {
  const r = await ask("msg_set", { p_chat: chat, p_what: what, p_value: value }, "That didn't save. Try again.");
  if (r.ok) revalidatePath("/messages", "layout");
  return r;
}
