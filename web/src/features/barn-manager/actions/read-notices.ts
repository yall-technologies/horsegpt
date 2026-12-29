"use server";
import { send } from "../data/call";
import { isId } from "../domain/parse-form";

/** Remembers that this person saw these announcements. */
export async function readNotices(ids: readonly string[]): Promise<void> {
  const rows = ids.filter(isId).map((announcement_id) => ({ announcement_id }));
  if (rows.length) await send("barn_announcement_reads", (sb) => sb.from("barn_announcement_reads").upsert(rows, { onConflict: "announcement_id,user_id", ignoreDuplicates: true }));
}
