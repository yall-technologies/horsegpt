import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { photoLinks } from "@/lib/data/horse-photos";
import type { HorseHeight } from "../domain/height";
import { SIDES, cleanMarks, type IdPhoto, type Side } from "../domain/id-photo";

type Row = { id: string; side: Side; photo_id: string; marks: unknown; animal_photos: { path: string } | { path: string }[] | null };
const pathOf = (r: Row) => (Array.isArray(r.animal_photos) ? r.animal_photos[0] : r.animal_photos)?.path ?? null;

/** The horse's heights, newest first, and its ID photos in the order they print. */
export async function loadIdentity(animalId: string): Promise<{ heights: HorseHeight[]; photos: IdPhoto[]; failed: boolean }> {
  const sb = await supabaseServer();
  const [heights, photos] = await Promise.all([
    loadRows<HorseHeight>(sb.from("horse_heights").select("id,inches,measured_on").eq("animal_id", animalId).order("measured_on", { ascending: false })),
    loadRows<Row>(sb.from("horse_id_photos").select("id,side,photo_id,marks,animal_photos(path)").eq("animal_id", animalId)),
  ]);
  const links = await photoLinks(photos.rows.map(pathOf));
  const rows = SIDES.flatMap(([side]) => photos.rows.filter((r) => r.side === side));
  return { heights: heights.rows.map((h) => ({ ...h, inches: Number(h.inches) })), failed: heights.state === "error" || photos.state === "error",
    photos: rows.map((r) => ({ id: r.id, side: r.side, photo_id: r.photo_id, marks: cleanMarks(r.marks), url: links.get(pathOf(r) ?? "") ?? null })) };
}
