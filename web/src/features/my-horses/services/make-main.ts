import "server-only";
import type { supabaseServer } from "@core/supabase/server";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

// A main photo from before the gallery has no line of its own. Give it one before another photo takes its place, so it isn't lost.
async function keepOlder(sb: Db, animalId: string, me: string) {
  const { data } = await sb.from("animals").select("photo_path").eq("id", animalId).eq("owner_id", me).maybeSingle();
  const path = (data as { photo_path: string | null } | null)?.photo_path;
  if (!path?.startsWith(`${me}/`)) return;
  const { count } = await sb.from("animal_photos").select("id", { count: "exact", head: true }).eq("animal_id", animalId).eq("path", path);
  if (count === 0) await sb.from("animal_photos").insert({ animal_id: animalId, path });
}

// One photo at a time is the main one. The owner's own photo is also kept on the horse itself, which other screens read;
// the database only takes a photo from the owner's folder there, so a helper's photo is main through the gallery.
export async function makeMain(sb: Db, animalId: string, photo: { id: string; path: string }, me: string): Promise<boolean> {
  const off = await sb.from("animal_photos").update({ is_cover: false }).eq("animal_id", animalId).eq("is_cover", true).neq("id", photo.id);
  if (off.error) return false;
  const on = await sb.from("animal_photos").update({ is_cover: true }).eq("id", photo.id).select("id");
  if (on.error || !on.data?.length) return false;
  if (!photo.path.startsWith(`${me}/`)) return true;
  await keepOlder(sb, animalId, me);
  await sb.from("animals").update({ photo_path: photo.path }).eq("id", animalId).eq("owner_id", me);
  return true;
}
