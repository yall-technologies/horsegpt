import "server-only";
import { db, loaded, savedError, type Saved } from "@core/data/db";
import { readRows } from "./call";

export type Follow = { id: string; kind: "place" | "series"; label: string };
const MOST = 500;

/** Which of this event's arena and yearly show the member follows. Null when nothing can be told. */
export async function eventFollow(event: string): Promise<{ place: boolean; series: boolean } | null> {
  return (await readRows<{ place: boolean; series: boolean }>("my_event_follow", { p_event: event })).rows[0] ?? null;
}
export async function myFollows() {
  const { sb, userId } = await db();
  const { data, error } = await sb.from("event_follows").select("id,kind,label").eq("user_id", userId ?? "").order("label").limit(MOST);
  return loaded(data as Follow[] | null, error, "myFollows");
}
export async function dropFollow(id: string): Promise<Saved<string>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("event_follows").delete().eq("id", id).eq("user_id", userId);
  return error ? savedError(error, "dropFollow") : { ok: true, id };
}
