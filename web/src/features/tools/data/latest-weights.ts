import "server-only";
import { kgToLb } from "@/lib/units-system";
import { db } from "@core/data/db";
import { HEAVIEST_HORSE_LB } from "../domain/shared";

const RECORDS_READ = 800;
const HORSES_READ = 500;
const LIGHTEST_LB = 30;

// The last weight on file for each horse, to pre-fill the calculators.
export type HorseWeight = { lb: number; on: string };
/** The latest weight written on each horse's care records (kind "weight"), in pounds. Only a plain number or a number with lb or kg counts. */
export async function latestWeights(horseIds: string[]): Promise<Record<string, HorseWeight>> {
  const { sb, userId } = await db();
  const out: Record<string, HorseWeight> = {};
  if (!userId || !horseIds.length) return out;
  const { data } = await sb.from("care_records").select("animal_id,occurred_on,details").eq("kind", "weight").in("animal_id", horseIds.slice(0, HORSES_READ))
    .order("occurred_on", { ascending: false }).limit(RECORDS_READ);
  for (const r of (data ?? []) as { animal_id: string; occurred_on: string; details: { result?: string; amount?: string } | null }[]) {
    if (out[r.animal_id]) continue;
    const text = `${r.details?.result ?? ""} ${r.details?.amount ?? ""}`;
    const m = /(\d[\d,]*(?:\.\d+)?)\s*(kg|kgs|kilos?|lb|lbs|pounds?)?/i.exec(text);
    if (!m) continue;
    let lb = Number((m[1] ?? "").replace(/,/g, ""));
    if (/^k/i.test(m[2] ?? "")) lb = kgToLb(lb);
    if (lb >= LIGHTEST_LB && lb <= HEAVIEST_HORSE_LB) out[r.animal_id] = { lb: Math.round(lb), on: r.occurred_on };
  }
  return out;
}
