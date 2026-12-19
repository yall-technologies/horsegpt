import "server-only";
import { call } from "./call";

// Whether I can change this chat's settings (horsegpt.dm_is_chat_admin). Only decides which buttons show.
export async function chatIsAdmin(thread: string): Promise<boolean> {
  const r = await call<boolean>("dm_is_chat_admin", { p_thread: thread });
  return r.ok && r.data === true;
}
