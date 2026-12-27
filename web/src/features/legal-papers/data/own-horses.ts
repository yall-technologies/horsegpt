import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { OwnHorse } from "../domain/horse-words";

const COLUMNS = "id,name,barn_name,foal_year,color,breed,sex,registry_ref,markings";
/** Horses the member owns, or co-owns with the right to edit the record. The database asks the same before a horse goes on a paper. */
export async function ownHorses(): Promise<Loaded<OwnHorse>> {
  const { sb, userId } = await db();
  if (!userId) return { state: "ok", rows: [] };
  const shares = await loadRows<{ animal_id: string }>(sb.from("horse_ownership_shares").select("animal_id").eq("user_id", userId).eq("status", "active").eq("permission", "edit"));
  if (shares.state === "error") return { state: "error", rows: [] };
  const ids = shares.rows.map((s) => s.animal_id);
  const mine = sb.from("animals").select(COLUMNS);
  return loadRows<OwnHorse>((ids.length ? mine.or(`owner_id.eq.${userId},id.in.(${ids.join(",")})`) : mine.eq("owner_id", userId)).order("name"));
}
