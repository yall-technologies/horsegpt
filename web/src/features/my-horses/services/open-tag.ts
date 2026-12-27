import "server-only";
import { plainPath } from "@core/supabase/plain-path";
import { supabaseService } from "@core/supabase/service";
import type { TagView } from "../domain/tag-view";

const PHOTO_SECONDS = 3600;

/** What a scanned tag shows, for anyone. null: that code isn't in use. "down": it couldn't be checked. */
export async function openTag(token: string): Promise<{ view: TagView; photoUrl: string | null } | null | "down"> {
  const svc = supabaseService();
  if (!svc) return "down";
  const { data, error } = await svc.rpc("horse_tag_open", { p_token: token });
  if (error) return "down";
  if (!data) return null;
  const view = data as TagView;
  const link = view.photo && plainPath(view.photo) ? await svc.storage.from("photos").createSignedUrl(view.photo, PHOTO_SECONDS) : null;
  return { view, photoUrl: link?.data?.signedUrl ?? null };
}
