import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { ask } from "@core/desk/call";

export type Camp = { id: string; group_id: string; title: string; about: string | null; place: string | null; from_on: string; to_on: string; places: number; ages: string | null; price_cents: number | null; bring: string | null; status: string };
export type CampRider = { rider_id: string; name: string; status: "in" | "waiting"; horse: string | null; note: string | null; paid_on: string | null; came_on: string[]; mine: boolean; place_in_line: number | null };
const COLUMNS = "id,group_id,title,about,place,from_on,to_on,places,ages,price_cents,bring,status";

export async function camps(group: string) {
  const { sb } = await db();
  return loadRows<Camp>(sb.from("club_camps").select(COLUMNS).eq("group_id", group).order("from_on", { ascending: false }));
}
export async function camp(id: string): Promise<Camp | null> {
  const { sb } = await db();
  return (await loadRows<Camp>(sb.from("club_camps").select(COLUMNS).eq("id", id))).rows[0] ?? null;
}
export const campList = (id: string) => ask<CampRider>("club_camp_list", { p_camp: id });
export async function placesLeft(id: string): Promise<number | null> {
  return (await ask<number>("club_camp_free", { p_camp: id })).rows[0] ?? null;
}
