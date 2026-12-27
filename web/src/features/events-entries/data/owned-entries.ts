import "server-only";
import { db, loaded } from "@core/data/db";

const MOST = 1000;
export type OwnedEntry = {
  id: string; entrant_id: string | null; rider_name: string | null; horse_name: string | null; status: string;
  classes: { name: string } | null; animals: { name: string } | null; events: { slug: string; name: string; starts_on: string; ends_on: string | null } | null;
};
export type HorseNumbers = { id: string; registry_ref: string | null; foal_year: number | null };

/** Coming-up entries on the member's own horses that someone else sent. */
export async function ownedEntries(today: string) {
  const { sb, userId } = await db();
  const me = userId ?? "";
  if (!me) return { rows: [], failed: false };
  const mine = await sb.from("animals").select("id").eq("owner_id", me).limit(MOST);
  const horses = loaded(mine.data as { id: string }[] | null, mine.error, "ownedEntries horses");
  if (!horses.rows.length) return { rows: [], failed: horses.failed };
  const { data, error } = await sb.from("entries").select("id,entrant_id,rider_name,horse_name,status,classes(name),animals(name),events(slug,name,starts_on,ends_on)")
    .in("animal_id", horses.rows.map((h) => h.id)).order("created_at", { ascending: false }).limit(MOST);
  const r = loaded(data as unknown as OwnedEntry[] | null, error, "ownedEntries");
  const rows = r.rows.filter((e) => e.entrant_id !== me && e.events && (e.events.ends_on ?? e.events.starts_on) >= today).sort((a, b) => (a.events?.starts_on ?? "").localeCompare(b.events?.starts_on ?? ""));
  return { rows, failed: r.failed };
}
/** Registration number and foal year, for the horses a member can pick. */
export async function horseNumbers(ids: string[]): Promise<HorseNumbers[]> {
  if (!ids.length) return [];
  const { sb } = await db();
  const { data, error } = await sb.from("animals").select("id,registry_ref,foal_year").in("id", ids.slice(0, MOST));
  return loaded(data as HorseNumbers[] | null, error, "horseNumbers").rows;
}
