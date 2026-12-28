import "server-only";
import { db, savedError, type Saved } from "@core/data/db";

/** Saves a look on the horse's care records. Writes the live care_records columns (area_code, occurred_on);
 *  note lib/data/care.ts addCareRecord still writes "area"/"date", which the live table doesn't have. */
export async function addLookToCare(r: { animalId: string; area: string; kind: string; title: string; date: string; details: Record<string, unknown> }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("care_records").insert({
    animal_id: r.animalId, area_code: r.area, kind: r.kind, title: r.title.slice(0, 200), occurred_on: r.date, details: r.details, created_by: userId,
  }).select("id").single();
  if (error || !data) return savedError(error, "addLookToCare");
  return { ok: true, id: (data as { id: string }).id };
}

/** Has this review already been saved to the horse's care records? */
export async function careRecordForReview(reviewId: string, kind: string): Promise<string | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("care_records").select("id").eq("kind", kind).contains("details", { reviewId }).limit(1);
  return ((data ?? []) as { id: string }[])[0]?.id ?? null;
}
