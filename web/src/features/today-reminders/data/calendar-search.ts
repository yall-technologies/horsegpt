import "server-only";
import { db, notBuiltYet, type Loaded } from "@core/data/db";
import { likeWords } from "../domain/like-words";

export type Found = { id: string; title: string; area: string; startsAt: string; status: string; repeats: boolean };
const FOUND_MAX = 60;

/** Dates this member can see whose name or notes hold the words. The table's own read rule decides which. */
export async function searchItems(q: string): Promise<Loaded<Found>> {
  const { sb, userId } = await db();
  const like = likeWords(q);
  if (!userId || !like) return { rows: [], failed: false };
  const { data, error } = await sb.from("calendar_events").select("id,title,area_code,starts_at,status,repeat_freq")
    .or(`title.ilike.${like},notes.ilike.${like}`).neq("status", "cancelled").order("starts_at", { ascending: false }).limit(FOUND_MAX);
  if (error) return { rows: [], failed: !notBuiltYet(error) };
  type Row = { id: string; title: string; area_code: string; starts_at: string; status: string; repeat_freq: string };
  return { failed: false, rows: (data as Row[]).map((r) => ({ id: r.id, title: r.title, area: r.area_code, startsAt: r.starts_at, status: r.status, repeats: r.repeat_freq !== "none" })) };
}
