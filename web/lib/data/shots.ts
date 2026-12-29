import "server-only";
import type { ShotRecord } from "@/lib/shots-view";
import { cogginsEndDate } from "@/lib/vaccines";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

// Vaccine, deworming, fecal egg count and Coggins records (care_records kinds vaccine, deworm, fecal_count, coggins) for all my horses.
// details: product, lot, givenBy, vaccine_keys[] (which AAEP vaccines the shot covered), epg + result (fecal count), findings.
export async function listShotRecords(): Promise<Loaded<ShotRecord>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ animal_id: string; kind: string; occurred_on: string; title: string | null; details: Record<string, unknown> | null; expires_on: string | null; next_due_on: string | null }>(
    sb.from("care_records").select("animal_id,kind,occurred_on,title,details,expires_on,next_due_on").in("kind", ["vaccine", "deworm", "fecal_count", "coggins"]).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(3000));
  return { state: r.state, rows: r.rows.map((x) => ({ horseId: x.animal_id, kind: x.kind, on: x.occurred_on, title: x.title, details: x.details, expiresOn: x.kind === "coggins" ? cogginsEndDate(x.expires_on, x.next_due_on) : x.expires_on })) };
}
