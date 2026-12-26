import "server-only";
import { db, loaded } from "@core/data/db";

export type Notice = { id: string; class_id: string | null; audience: string; body: string; sent_to: number; parent_copies: number; created_at: string };

export async function noticeHistory(eventId: string) {
  const { sb } = await db();
  const { data, error } = await sb.from("event_blasts").select("id,class_id,audience,body,sent_to,parent_copies,created_at").eq("event_id", eventId).order("created_at", { ascending: false }).limit(100);
  return loaded(data as Notice[] | null, error, "event_blasts");
}
