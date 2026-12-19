import "server-only";
import type { Loaded } from "@core/data/safe";
import { listInbox } from "./list-inbox";

// 1:1 conversations for older callers (lib/data/messages.ts shim). New screens use listInbox with a tab.
export type Thread = { thread_id: string; other_id: string; other_name: string; last_body: string | null; last_at: string | null; unread: number };

export async function listThreads(): Promise<Loaded<Thread>> {
  const r = await listInbox("chats");
  return {
    ...r,
    rows: r.rows.map((t) => ({ thread_id: t.thread_id, other_id: t.other_id ?? "", other_name: t.title, last_body: t.last_body, last_at: t.last_at, unread: t.unread })),
  };
}
