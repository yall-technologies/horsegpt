import "server-only";
import { listNotifications } from "./social";

// The number on the Notifications menu item: the same query and the same count as the Notifications page's "Unread (n)".
export async function unreadCount(): Promise<number> {
  const all = await listNotifications();
  return all.state === "ok" ? all.rows.filter((n) => !n.read_at).length : 0;
}
