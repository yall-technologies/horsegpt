import "server-only";
import { db, savedError } from "@core/data/db";

export type NewHealth = { animalId: string; areaCode: string; kind: string; date: string; title: string; details: string | null };

/** Adds health records (horsegpt.care_records). */
export async function importHealth(rows: NewHealth[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!rows.length) return { ok: true, count: 0 };
  const { data, error } = await sb.from("care_records").insert(rows.map((r) => ({
    created_by: userId, animal_id: r.animalId, area_code: r.areaCode, kind: r.kind, occurred_on: r.date, title: r.title,
    details: r.details ? { notes: r.details, imported: true } : { imported: true },
  }))).select("id");
  if (error || !data) return savedError(error, "importHealth");
  return { ok: true, count: data.length };
}
