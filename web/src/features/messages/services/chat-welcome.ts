import "server-only";
import { call } from "./call";

// A chat's welcome note, if its admins wrote one and Admin has welcome notes on (horsegpt.dm_welcome).
export async function chatWelcome(thread: string): Promise<string | null> {
  const r = await call<string | null>("dm_welcome", { p_thread: thread });
  return r.ok ? r.data : null;
}
