import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

const LINK_SECONDS = 3600;

/** Links that open private photos for an hour, by path. */
export async function photoLinks(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const want = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!want.length) return new Map();
  const sb = await supabaseServer();
  const { data } = await sb.storage.from("photos").createSignedUrls(want, LINK_SECONDS);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

/** The gallery photo picked as main, by horse. A horse without one keeps the photo saved on the horse itself. */
export async function coverPaths(animalIds: string[]): Promise<Map<string, string>> {
  if (!animalIds.length) return new Map();
  const sb = await supabaseServer();
  const r = await loadRows<{ animal_id: string; path: string }>(sb.from("animal_photos").select("animal_id,path").in("animal_id", animalIds).eq("is_cover", true));
  return new Map(r.rows.map((p) => [p.animal_id, p.path]));
}
