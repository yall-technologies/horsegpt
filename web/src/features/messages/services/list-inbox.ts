import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { InboxTab } from "../domain/inbox-tabs";
import type { ThreadKind } from "../domain/thread-kind";
import type { InboxFilter } from "../domain/inbox-filter";

// One inbox tab (horsegpt.dm_inbox_ex, Messages change file M3): Chats (1:1), Groups (group and team chats), Requests,
// Archived. Blocked members are left out by the database; pinned first, then newest.
export type InboxRow = {
  thread_id: string; kind: ThreadKind; title: string; other_id: string | null; last_body: string | null;
  last_at: string | null; unread: number; muted: boolean; pinned: boolean;
};

type Row = {
  thread_id: string; kind: ThreadKind; title: string | null; other_user: string | null; other_name: string | null;
  last_message_at: string | null; preview: string | null; unread: number | null; muted: boolean; pinned: boolean;
};

// With a filter or one of my folders it reads every chat in use instead (horsegpt.dm_inbox_view); Spam is its own box.
export async function listInbox(tab: InboxTab, filter: InboxFilter | null = null, folder: string | null = null): Promise<Loaded<InboxRow>> {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(filter || folder
    ? sb.rpc("dm_inbox_view", { p_box: filter === "spam" ? "spam" : "all", p_filter: filter === "spam" ? null : filter, p_folder: folder })
    : sb.rpc("dm_inbox_ex", { p_box: tab }));
  return {
    ...r,
    rows: r.rows.map((t) => ({
      thread_id: t.thread_id, kind: t.kind, title: t.title ?? t.other_name ?? "Member", other_id: t.other_user,
      last_body: t.preview, last_at: t.last_message_at, unread: t.unread ?? 0, muted: Boolean(t.muted), pinned: Boolean(t.pinned),
    })),
  };
}
