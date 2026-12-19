import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";

const MAX_SKETCH_POINTS = 300;

export type ImportedRide = { id: string; onDate: string; minutes: number | null; distanceM: number | null; what: string | null; animalId: string | null; points: number; route: [number, number][] };

export async function recentImports(limit = 10): Promise<Loaded<ImportedRide>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("training_logs").select("id,on_date,minutes,distance_m,what,animal_id,route")
    .eq("rider_id", userId).eq("source", "import").order("created_at", { ascending: false }).limit(limit);
  const out = loaded((data ?? []) as { id: string; on_date: string; minutes: number | null; distance_m: number | null; what: string | null; animal_id: string | null; route: { coordinates?: number[][] } | null }[], error, "recentImports");
  return {
    failed: out.failed,
    rows: out.rows.map((r) => {
      const c = Array.isArray(r.route?.coordinates) ? r.route!.coordinates! : [];
      const step = Math.max(1, Math.ceil(c.length / MAX_SKETCH_POINTS));
      return {
        id: r.id, onDate: r.on_date, minutes: r.minutes, distanceM: r.distance_m === null ? null : Number(r.distance_m), what: r.what, animalId: r.animal_id,
        points: c.length, route: c.filter((_, i) => i % step === 0 || i === c.length - 1).map((p) => [Number(p[0]), Number(p[1])] as [number, number]),
      };
    }),
  };
}
