import "server-only";
import { db, savedError } from "@core/data/db";

// ---- imports ---------------------------------------------------------------------------------------
export type NewLog = {
  animalId: string | null; onDate: string; minutes: number | null; distanceM: number | null; avgSpeedMps: number | null;
  what: string | null; notes: string | null; route: unknown | null; kind: "ride" | "trail";
};

export async function importLogs(rows: NewLog[]): Promise<{ ok: true; ids: string[] } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!rows.length) return { ok: true, ids: [] };
  const { data, error } = await sb.from("training_logs").insert(rows.map((r) => ({
    rider_id: userId, animal_id: r.animalId, kind: r.kind, on_date: r.onDate, minutes: r.minutes, distance_m: r.distanceM,
    avg_speed_mps: r.avgSpeedMps, what: r.what, notes: r.notes, route: r.route, source: "import",
  }))).select("id");
  if (error || !data) return savedError(error, "importLogs");
  return { ok: true, ids: (data as { id: string }[]).map((d) => d.id) };
}
