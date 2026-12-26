import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { LIST } from "../config/limits";
import type { GalleryPhoto } from "../domain/gallery-photo";
import { photoLinks } from "@/lib/data/horse-photos";

type Row = { id: string; path: string; caption: string | null; is_cover: boolean; taken_on: string | null; uploaded_by: string };

/** Every photo on a horse, main one first. A main photo from before the gallery has no row, so it comes back without an id. */
export async function loadGallery(animalId: string, me: string, savedOnHorse: string | null): Promise<Loaded<GalleryPhoto>> {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(sb.from("animal_photos").select("id,path,caption,is_cover,taken_on,uploaded_by").eq("animal_id", animalId).order("created_at", { ascending: false }).limit(LIST.photos));
  const picked = r.rows.some((p) => p.is_cover);
  const older = savedOnHorse && !r.rows.some((p) => p.path === savedOnHorse) ? savedOnHorse : null;
  const links = await photoLinks([...r.rows.map((p) => p.path), older]);
  const rows: GalleryPhoto[] = r.rows.map((p) => ({ id: p.id, path: p.path, caption: p.caption, takenOn: p.taken_on, url: links.get(p.path) ?? null, mine: p.uploaded_by === me,
    main: picked ? p.is_cover : p.path === savedOnHorse }));
  if (older) rows.push({ id: null, path: older, caption: null, takenOn: null, main: !picked, url: links.get(older) ?? null, mine: false });
  return { ...r, rows: rows.sort((a, b) => Number(b.main) - Number(a.main)) };
}
