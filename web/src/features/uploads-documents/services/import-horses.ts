import "server-only";
import { db, savedError } from "@core/data/db";

export type NewHorse = { name: string; barnName: string | null; breed: string | null; sex: string | null; color: string | null; foalYear: number | null };

/** Adds horses to the member's own list (the same animals insert the Horses screen uses). */
export async function importHorses(rows: NewHorse[]): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!rows.length) return { ok: true, count: 0 };
  const { data, error } = await sb.from("animals").insert(rows.map((h) => ({
    owner_id: userId, name: h.name, barn_name: h.barnName, breed: h.breed, sex: h.sex, color: h.color, foal_year: h.foalYear,
  }))).select("id");
  if (error || !data) return savedError(error, "importHorses");
  return { ok: true, count: data.length };
}
