import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { barnRows } from "./rows";

export type BarnHorse = { id: string; name: string; sex: string | null; owner: string | null };
type Row = { id: string; name: string; barn_name: string | null; sex: string | null; owner_id: string | null };

/** The horses at one barn, by the name people call them. A horse is at a barn when it boards there or its page says so. */
export const barnHorses = cache(async (barn: string): Promise<BarnHorse[]> => {
  const { sb } = await db();
  const boards = await barnRows<{ animal_id: string }>("barn_horses", "animal_id", barn, { eq: { ended_on: null } });
  const ids = boards.rows.map((r) => r.animal_id);
  const all = sb.from("animals").select("id,name,barn_name,sex,owner_id");
  const r = await loadRows<Row>(ids.length ? all.or(`farm_id.eq.${barn},id.in.(${ids.join(",")})`) : all.eq("farm_id", barn));
  return r.rows.map((a) => ({ id: a.id, name: a.barn_name || a.name, sex: a.sex, owner: a.owner_id })).sort((a, b) => a.name.localeCompare(b.name));
});
