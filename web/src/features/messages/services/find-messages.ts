import "server-only";
import { coverRows } from "../domain/cover-rows";
import type { FoundMessage } from "../domain/types";
import { rows } from "./rows";

export async function findMessages(q: string, chat: string | null = null) {
  const r = await rows<FoundMessage>("msg_search", { p_q: q, p_chat: chat });
  return { ...r, rows: coverRows(r.rows, "body") };
}
