"use server";
import { revalidatePath } from "next/cache";
import type { Later, Result } from "../domain/types";
import { ask } from "../services/ask";

export async function addLater(l: Later): Promise<Result<string>> {
  const r = await ask<string>("msg_later_add", { p_chat: l.chat, p_kind: l.kind, p_body: l.body, p_due: l.due, p_repeats: l.repeats, p_message: l.message ?? null }, "That didn't save. Try again.");
  if (r.ok) revalidatePath("/messages/later");
  return r;
}
