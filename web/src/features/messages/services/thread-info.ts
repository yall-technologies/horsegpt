import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { ThreadKind } from "../domain/thread-kind";

// Header facts for any conversation the member can use (horsegpt.dm_thread_info, change file M3).
export type ThreadInfo = {
  thread_id: string; kind: ThreadKind; title: string | null; group_id: string | null; team_id: string | null;
  page_id: string | null; member_count: number; muted: boolean; pinned: boolean; archived: boolean;
};

export async function threadInfo(id: string): Promise<Loaded<ThreadInfo>> {
  const sb = await supabaseServer();
  return loadRows<ThreadInfo>(sb.rpc("dm_thread_info", { p_thread: id }));
}
