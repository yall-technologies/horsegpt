import "server-only";
import { db, loaded, type Loaded, type Saved } from "@core/data/db";
import type { Filters } from "../domain/filters";
import { change } from "./call";

export type SavedSearch = { id: string; query: string; filters: Filters; weekly: boolean; paused: boolean; last_hit_at: string | null; created_at: string };

export async function mySearches(): Promise<Loaded<SavedSearch>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("saved_alerts").select("id,query,filters,weekly,paused,last_hit_at,created_at")
    .eq("owner_id", userId).eq("target_kind", "event").not("filters", "is", null).order("created_at", { ascending: false });
  return loaded(data as SavedSearch[] | null, error, "mySearches");
}
export const saveSearch = (name: string, filters: Filters, weekly: boolean) => change<string>("event_search_save", { p_name: name, p_filters: filters, p_weekly: weekly });

export async function pauseSearch(id: string, paused: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  const { data, error } = await sb.from("saved_alerts").update({ paused }).eq("id", id).eq("owner_id", userId ?? "").select("id");
  return error || !data?.length ? { ok: false, error: "That search wasn't changed. Try again." } : { ok: true, id };
}
export async function dropSearch(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  const { error } = await sb.from("saved_alerts").delete().eq("id", id).eq("owner_id", userId ?? "");
  return error ? { ok: false, error: "That search wasn't deleted. Try again." } : { ok: true, id };
}
