import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { RACES_READ } from "../config/limits";
import type { Race } from "../domain/race";
import { RACE_COLS } from "./races";

/** Races still ahead with a fan club's horse or rider, by the exact name, soonest first. */
export async function fanRaces(kind: "horse" | "rider", name: string, today: string): Promise<Loaded<Race>> {
  const { sb } = await db();
  const r = await loadRows<{ race_cards: Race | null }>(sb.from("race_entries").select(`race_cards!inner(${RACE_COLS})`)
    .ilike(kind === "horse" ? "horse_name" : "jockey", name.trim().replace(/[\\%_]/g, "\\$&")).eq("scratched", false)
    .gte("race_cards.race_date", today).neq("race_cards.status", "official").limit(RACES_READ));
  const races = new Map(r.rows.flatMap((x) => (x.race_cards ? [[x.race_cards.id, x.race_cards] as const] : [])));
  return { state: r.state, rows: [...races.values()].sort((a, b) => a.race_date.localeCompare(b.race_date) || (a.starts_at ?? "").localeCompare(b.starts_at ?? "")) };
}
