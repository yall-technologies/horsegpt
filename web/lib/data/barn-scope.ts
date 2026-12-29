import "server-only";
import { cache } from "react";
import { teamPowers } from "@/lib/barn-team";
import { homesOf, scopeOf, type BarnScope, type Homes } from "@/lib/barn-scope";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { myBarns } from "./my-barns";
import { workBarn } from "./work-barn";

const MOST = 5000;

/** Where each horse lives, asked only for a person with two or more barns. `every` also counts barns they only visit or board at. */
const homes = cache(async (every: boolean): Promise<Homes | null> => {
  const ids = (await myBarns()).rows.filter((b) => every || teamPowers(b).team).map((b) => b.barn_id);
  if (ids.length < 2) return null;
  const { sb } = await db();
  const [boards, pages] = await Promise.all([
    loadRows<{ animal_id: string; barn_id: string }>(sb.from("barn_horses").select("animal_id,barn_id").in("barn_id", ids).is("ended_on", null).limit(MOST)),
    loadRows<{ id: string; farm_id: string }>(sb.from("animals").select("id,farm_id").in("farm_id", ids).limit(MOST)),
  ]);
  return homesOf([...boards.rows.map((r) => ({ animal: r.animal_id, barn: r.barn_id })), ...pages.rows.map((r) => ({ animal: r.id, barn: r.farm_id }))]);
});
export const barnHomes = () => homes(false);

/** What belongs on one barn's screens (the picked barn when none is named), or null for a person with one barn: then nothing is left out. */
export async function barnScope(barn?: string): Promise<BarnScope | null> {
  const [at, id] = await Promise.all([homes(false), barn ?? workBarn().then((b) => b?.id)]);
  return at && id ? scopeOf(at, id) : null;
}
/** The same for a person who visits: a vet with horses at two barns sees one barn's horses at a time. */
export async function visitScope(barn: string): Promise<BarnScope | null> {
  const at = await homes(true);
  return at && scopeOf(at, barn);
}
