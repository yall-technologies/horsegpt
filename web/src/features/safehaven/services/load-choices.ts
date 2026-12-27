import "server-only";
import { mineOnly } from "@/lib/data/land-rights";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { Named } from "./rows";

/** What a rescue horse can be tied to: a foster home, the member's own horse page, and their own public listing. */
export async function loadChoices() {
  const [{ sb, userId }, mine] = await Promise.all([db(), mineOnly()]);
  const [fosters, animals, listings] = await Promise.all([
    loadRows<Named>(sb.from("safehaven_fosters").select("id,name").or(mine).order("name").limit(LIST.fosters)),
    loadRows<Named & { barn_name: string | null }>(sb.from("animals").select("id,name,barn_name").eq("owner_id", userId ?? "").order("name").limit(LIST.own)),
    loadRows<{ id: string; horse_name: string }>(sb.from("rehoming_listings").select("id,horse_name").eq("owner_id", userId ?? "").order("created_at", { ascending: false }).limit(LIST.own)),
  ]);
  return { fosters: fosters.rows, animals: animals.rows.map((a): Named => ({ id: a.id, name: a.barn_name || a.name })), listings: listings.rows.map((l): Named => ({ id: l.id, name: l.horse_name })) };
}
export type Choices = Awaited<ReturnType<typeof loadChoices>>;
