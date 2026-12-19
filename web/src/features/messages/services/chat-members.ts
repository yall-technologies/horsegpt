import "server-only";
import { call } from "./call";

// The people in a chat, admins first, with their tag and nickname (horsegpt.dm_chat_members).
export type ChatMember = { link: string; name: string; handle: string | null; role: "owner" | "admin" | "member"; label: string | null; nickname: string | null; me: boolean };

export async function chatMembers(thread: string): Promise<ChatMember[] | null> {
  const r = await call<ChatMember[]>("dm_chat_members", { p_thread: thread });
  return r.ok ? r.data : null;
}
