import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { askOne } from "@core/desk/call";

export type Board = { days: number; followers: number; new_followers: number; shared: number; open_questions: number; offers_live: number; offers_saved: number; offers_used: number; scans: number; posts_waiting: number; listings: number; shows: number };
export const studioBoard = (page: string) => askOne<Board>("studio_board", { p_page: page });

export type WaitingPost = { id: string; body: string | null; publish_at: string | null };
/** Posts set for later as this page. */
export async function waitingPosts(page: string) {
  const { sb } = await db();
  return loadRows<WaitingPost>(sb.from("posts").select("id,body,publish_at").eq("as_profile", page).eq("state", "scheduled").order("publish_at"));
}
