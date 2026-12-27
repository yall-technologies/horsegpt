import "server-only";
import { db, loaded } from "@core/data/db";

const MOST = 1000;
export type OwnedEntry = {
  id: string; rider_name: string | null; horse_name: string | null; status: string;
  classes: { name: string } | null; animals: { name: string } | null; events: { slug: string; name: string; starts_on: string; ends_on: string | null } | null;
};
export type HorseNumbers = { id: string; registry_ref: string | null; foal_year: number | null };

/** Coming-up entries on the member's own horses that someone else sent. */
export async function ownedEntries(today: string) {
  const { sb, userId } = await db();
  const me = userId ?? "";
  if (!me) return { rows: [], failed: false };
  const { data, error } = await sb.from("entries").select("id,rider_name,horse_name,status,classes(name),animals!inner(name,owner_id),events!inner(slug,name,starts_on,ends_on)")
    .eq("animals.owner_id", me).neq("entrant_id", me).order("created_at", { ascending: false }).limit(MOST);
  const r = loaded(data as unknown as OwnedEntry[] | null, error, "ownedEntries");
  const rows = r.rows.filter((e) => e.events && (e.events.ends_on ?? e.events.starts_on) >= today).sort((a, b) => (a.events?.starts_on ?? "").localeCompare(b.events?.starts_on ?? ""));
  return { rows, failed: r.failed };
}
/** Registration number and foal year, for the horses a member can pick. */
export async function horseNumbers(ids: string[]): Promise<HorseNumbers[]> {
  if (!ids.length) return [];
  const { sb } = await db();
  const { data, error } = await sb.from("animals").select("id,registry_ref,foal_year").in("id", ids.slice(0, MOST));
  return loaded(data as HorseNumbers[] | null, error, "horseNumbers").rows;
}
