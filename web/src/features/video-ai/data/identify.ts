import "server-only";
import { db, savedError, type Saved } from "@core/data/db";

const HORSES_MAX = 40, PHOTO_MAX_BYTES = 5_000_000;

export type ChipHit = { animalId: string; name: string; mine: boolean };

/** Looks a microchip (or tattoo / registration) number up among horses I can see. The number never comes back. */
export async function findByNumber(value: string): Promise<{ ok: true; hits: ChipHit[] } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to search." };
  const { data, error } = await sb.rpc("animal_find_by_number", { p_value: value });
  if (error) { console.error("[vision] findByNumber:", error.message); return { ok: false, error: "The search didn't run. Check your signal and try again." }; }
  const rows = (data ?? []) as { animal_id: string; name: string; kind: string }[];
  const ids = [...new Set(rows.map((r) => r.animal_id))];
  const own = new Set<string>();
  if (ids.length) {
    const { data: mine } = await sb.from("animals").select("id").in("id", ids).eq("owner_id", userId);
    for (const m of (mine ?? []) as { id: string }[]) own.add(m.id);
  }
  const seen = new Set<string>();
  const hits = rows.filter((r) => !seen.has(r.animal_id) && seen.add(r.animal_id)).map((r) => ({ animalId: r.animal_id, name: r.name, mine: own.has(r.animal_id) }));
  hits.sort((a, b) => Number(b.mine) - Number(a.mine));
  return { ok: true, hits };
}

/** Keeps a microchip number on one of my horses (kept in the lockbox; only the horse's editors can read it). */
export async function saveChip(animalId: string, value: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc("animal_identifier_add", { p_animal: animalId, p_kind: "microchip", p_value: value });
  if (error) return savedError(error, "saveChip");
  return { ok: true, id: (data as string | null) ?? animalId };
}

export type MatchHorse = { id: string; name: string; callName: string; breed: string | null; sex: string | null; color: string | null; markings: string | null; foalYear: number | null; photoPath: string | null };

/** My own horses with what helps tell them apart (for the markings match). */
export async function horsesForMatching(): Promise<MatchHorse[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("animals").select("id,name,barn_name,breed,sex,color,markings,foal_year,photo_path")
    .eq("owner_id", userId).is("hidden_at", null).order("name").limit(HORSES_MAX);
  return ((data ?? []) as { id: string; name: string; barn_name: string | null; breed: string | null; sex: string | null; color: string | null; markings: string | null; foal_year: number | null; photo_path: string | null }[])
    .map((h) => ({ id: h.id, name: h.name, callName: h.barn_name?.trim() || h.name, breed: h.breed, sex: h.sex, color: h.color, markings: h.markings, foalYear: h.foal_year, photoPath: h.photo_path }));
}

/** A horse's main photo (private "photos" bucket), for comparing markings. Null when there isn't one. */
export async function horsePhoto(path: string): Promise<Uint8Array | null> {
  const { sb } = await db();
  const { data, error } = await sb.storage.from("photos").download(path);
  if (error || !data || data.size > PHOTO_MAX_BYTES) return null;
  return new Uint8Array(await data.arrayBuffer());
}
