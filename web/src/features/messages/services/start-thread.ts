import "server-only";
import { Sent } from "../domain/messages-data-shared";
import { call } from "./call";
import { sendMessage } from "./send-message";

// Opens (or reuses) the conversation with a member, then sends the first message. Returns the thread id.
export async function startThread(to: string, body: string): Promise<Sent<string>> {
  const t = await call<string>("dm_open", { p_user: to });
  if (!t.ok) return t;
  const s = await sendMessage(t.data, body);
  return s.ok ? { ok: true, data: t.data } : s;
}
