"use server";
import type { Result } from "../domain/types";
import { ask } from "../services/ask";

export async function deleteMessage(id: string): Promise<Result> {
  const gone = await ask("msg_delete", { p_id: id }, "It's still there. Try again.");
  if (gone.ok || gone.code !== "missing") return gone;
  const direct = await ask("dm_delete_message", { p_id: id }, "It's still there. Try again.");
  if (direct.ok || direct.code !== "missing") return direct;
  return ask("group_chat_delete", { p_id: id }, "It's still there. Try again.");
}
