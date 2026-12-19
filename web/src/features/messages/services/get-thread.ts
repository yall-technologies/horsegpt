import "server-only";
import { memberHandles } from "@features/social-feed/server";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

export type ThreadCard = {
  thread_id: string; other_id: string; other_name: string; other_handle: string | null; i_follow: boolean; follows_me: boolean;
  blocked: boolean; can_message: string; other_read_at: string | null;
};

export async function getThread(id: string): Promise<Loaded<ThreadCard>> {
  const sb = await supabaseServer();
  const r = await loadRows<ThreadCard & { other_member_no?: unknown }>(sb.rpc("dm_thread_card", { p_thread: id }));
  const h = await memberHandles(r.rows.map((t) => t.other_id));
  return { ...r, rows: r.rows.map(({ other_member_no: _n, ...t }) => ({ ...t, other_handle: h.get(t.other_id) ?? null })) };
}
