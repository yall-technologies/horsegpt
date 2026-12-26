import "server-only";
import { memberHandles } from "@/lib/data/handles";
import type { ChatPerson } from "../domain/types";
import { rows } from "./rows";

export async function chatPeople(chat: string): Promise<ChatPerson[]> {
  const r = await rows<Omit<ChatPerson, "handle">>("msg_people", { p_chat: chat });
  const handles = await memberHandles(r.rows.map((p) => p.user_id));
  return r.rows.map((p) => ({ ...p, handle: handles.get(p.user_id) ?? null }));
}
