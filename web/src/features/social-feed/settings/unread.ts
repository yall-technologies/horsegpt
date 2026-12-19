import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { listNotifications } from "../feed/social-data";

// The number on the Notifications menu item: the same count as the Notifications page's "Unread (n)"
// (unread among the newest 60). Uses the count-only RPC (runs on every page); falls back to counting the list.
export async function unreadCount(): Promise<number> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("social_unread_count");
  if (!error && typeof data === "number") return data;
  const all = await listNotifications();
  return all.state === "ok" ? all.rows.filter((n) => !n.read_at).length : 0;
}
