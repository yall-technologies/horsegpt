import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Standing } from "../domain/series-points";
import { readRows } from "./call";

export type Series = {
  id: string; owner_id: string; name: string; about: string | null; points: (number | string)[]; counts_for: "rider" | "horse" | "team";
  best_shows: number | null; min_shows: number; is_public: boolean;
};
export type SeriesShow = { event_id: string; times: number | string; events: { name: string; slug: string; starts_on: string; status: string } | null };
const COLS = "id,owner_id,name,about,points,counts_for,best_shows,min_shows,is_public";

export async function mySeries(): Promise<Loaded<Series>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("event_series").select(COLS).eq("owner_id", userId).order("created_at", { ascending: false });
  return loaded(data as Series[] | null, error, "event_series");
}
/** One series the member may see (their own, or a public one), and whether they run it. */
export async function seriesOne(id: string): Promise<{ series: Series | null; mine: boolean; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { series: null, mine: false, failed: false };
  const [r, mine] = await Promise.all([sb.from("event_series").select(COLS).eq("id", id).maybeSingle(), sb.rpc("series_mine", { p_series: id })]);
  return { series: (r.data as Series | null) ?? null, mine: mine.data === true, failed: Boolean(r.error) };
}
export async function seriesShows(id: string): Promise<Loaded<SeriesShow>> {
  const { sb } = await db();
  const { data, error } = await sb.from("event_series_shows").select("event_id,times,events(name,slug,starts_on,status)").eq("series_id", id);
  const r = loaded(data as unknown as SeriesShow[] | null, error, "event_series_shows");
  return { ...r, rows: r.rows.sort((a, b) => (a.events?.starts_on ?? "").localeCompare(b.events?.starts_on ?? "")) };
}
export const seriesStandings = (id: string) => readRows<Standing>("series_standings", { p_series: id });

export async function publicSeriesFor(eventId: string): Promise<{ id: string; name: string }[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data, error } = await sb.from("event_series_shows").select("event_series(id,name,is_public)").eq("event_id", eventId);
  const rows = loaded(data as unknown as { event_series: { id: string; name: string; is_public: boolean } | null }[] | null, error, "event_series_shows").rows;
  return rows.flatMap((x) => (x.event_series?.is_public ? [x.event_series] : []));
}
