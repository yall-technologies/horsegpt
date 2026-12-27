import "server-only";
import { todayIn } from "@/lib/care-dates";
import { memberNames } from "@/lib/data/member-names";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { COLS, type Pet, type Sit, type SitAhead } from "./rows";

/** The sits the member set up, and the ones they are the sitter for. The database shows a sit to its sitter from the first day to the last; before that they get only its days. */
export async function loadSitting() {
  const [{ sb, userId }, tz] = await Promise.all([db(), getTz()]);
  if (!userId) return null;
  const [sits, pets, ahead] = await Promise.all([
    loadRows<Sit>(sb.from("barnpets_sits").select(COLS.sit).order("starts_on", { ascending: false }).limit(LIST.sits)),
    loadRows<Pet>(sb.from("barnpets_animals").select(COLS.pet).eq("owner_id", userId).eq("status", "active").is("passed_on", null).order("name").limit(LIST.pets)),
    loadRows<SitAhead>(sb.rpc("pet_sits_ahead")),
  ]);
  const theirs = sits.rows.filter((s) => s.sitter_id === userId), ids = [...new Set(sits.rows.flatMap((s) => s.pet_ids))];
  const [names, inSits] = await Promise.all([memberNames([...sits.rows, ...ahead.rows].flatMap((s) => [s.owner_id, s.sitter_id])),
    ids.length ? loadRows<Pet>(sb.from("barnpets_animals").select(COLS.pet).in("id", ids).limit(LIST.pets)) : { rows: [], state: "ok" as const }]);
  return {
    today: todayIn(tz), pets: pets.rows, names, byId: new Map(inSits.rows.map((p) => [p.id, p])), given: sits.rows.filter((s) => s.owner_id === userId), theirs, ahead: ahead.rows,
    failed: [sits, pets, ahead, inSits].some((r) => r.state === "error"),
  };
}
export type Sitting = NonNullable<Awaited<ReturnType<typeof loadSitting>>>;
