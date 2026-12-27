import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { RACES_READ } from "../config/limits";
import type { Race } from "../domain/race";
import { racesByIds } from "./races";

/** Races still ahead with a fan club's horse or rider, by the exact name, soonest first. */
export async function fanRaces(kind: "horse" | "rider", name: string, today: string): Promise<Loaded<Race>> {
  const { sb } = await db();
  const lines = await loadRows<{ card_id: string }>(sb.from("race_entries").select("card_id")
    .ilike(kind === "horse" ? "horse_name" : "jockey", name.trim().replace(/[\\%_]/g, "\\$&")).eq("scratched", false)
    .order("created_at", { ascending: false }).limit(RACES_READ));
  if (lines.state !== "ok") return { state: lines.state, rows: [] };
  const races = await racesByIds(lines.rows.map((x) => x.card_id));
  return { ...races, rows: races.rows.filter((r) => r.race_date >= today && r.status !== "official")
    .sort((a, b) => a.race_date.localeCompare(b.race_date) || (a.starts_at ?? "").localeCompare(b.starts_at ?? "")) };
}
