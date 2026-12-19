import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { LIST } from "../config/limits";

// ---- calendar feed links -------------------------------------------------------------------------
export type Feed = { id: string; label: string | null; createdAt: string; lastUsedAt: string | null };

export async function listFeeds(): Promise<Loaded<Feed>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("calendar_feeds").select("id,label,created_at,last_used_at")
    .eq("user_id", userId).is("revoked_at", null).order("created_at", { ascending: false }).limit(LIST.feeds);
  const out = loaded((data ?? []) as { id: string; label: string | null; created_at: string; last_used_at: string | null }[], error, "listFeeds");
  return { rows: out.rows.map((r) => ({ id: r.id, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at })), failed: out.failed };
}
