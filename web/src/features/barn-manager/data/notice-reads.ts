import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

/** How many people opened each announcement you sent. */
export async function noticeReads(ids: readonly string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  const { sb } = await db();
  const { rows } = await loadRows<{ announcement_id: string }>(sb.from("barn_announcement_reads").select("announcement_id").in("announcement_id", [...ids]));
  return rows.reduce<Record<string, number>>((sum, r) => ({ ...sum, [r.announcement_id]: (sum[r.announcement_id] ?? 0) + 1 }), {});
}
