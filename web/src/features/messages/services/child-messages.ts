import "server-only";
import { rows } from "./rows";
import { signFiles } from "./sign-files";
import type { ChildMessage } from "../domain/types";

/** Oldest first. The database writes down that the parent looked. */
export async function childMessages(teen: string, chat: string, before: string | null, limit: number) {
  const r = await rows<ChildMessage>("guardian_msg_list", { p_teen: teen, p_chat: chat, p_before: before, p_limit: limit });
  return { ...r, rows: await signFiles(r.rows.reverse()) };
}
