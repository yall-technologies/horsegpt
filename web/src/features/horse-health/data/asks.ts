import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { AskReason, AskStatus } from "../domain/asks";
import { namesOf } from "./names";

export type Ask = { id: string; animalId: string; horse: string; askerId: string; asker: string; why: AskReason; status: AskStatus; days: number | null; at: string; mine: boolean };
type Row = { id: string; animal_id: string; asker_id: string; why: AskReason; status: AskStatus; days: number | null; created_at: string; animals: { name: string; barn_name: string | null } | null };
const MOST = 100;

/** Asks to see health records: the ones that need my answer and the ones I sent, newest first. The database shows no others. */
export async function myAsks() {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const read = await loadRows<Row>(sb.from("health_asks").select("id,animal_id,asker_id,why,status,days,created_at,animals(name,barn_name)").order("created_at", { ascending: false }).limit(MOST));
  const names = await namesOf(read.rows.map((r) => r.asker_id));
  return { failed: read.state === "error", rows: read.rows.map((r): Ask => ({ id: r.id, animalId: r.animal_id, horse: r.animals?.barn_name || r.animals?.name || "Your horse", askerId: r.asker_id,
    asker: names.get(r.asker_id) ?? "A member", why: r.why, status: r.status, days: r.days, at: r.created_at, mine: r.asker_id === userId })) };
}
