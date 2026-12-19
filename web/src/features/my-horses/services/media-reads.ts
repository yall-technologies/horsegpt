import "server-only";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";

export type Media = { id: string; kind: "photo" | "video"; path: string; seconds: number | null; caption: string | null; state: string; added_by: string; url: string | null };
const LINK_SECONDS = 3600;

// The Photos and video tab: newest first, each with a link that works for an hour, plus the size limits.
export async function mediaFor(animalId: string) {
  const sb = await supabaseServer();
  const s = await liveNumbers(["horse_media_page", "horse_photo_max_mb", "horse_video_max_mb"] as const);
  const { data, error } = await sb.from("horse_media").select("id,kind,bucket,path,seconds,caption,state,added_by").eq("animal_id", animalId)
    .order("created_at", { ascending: false }).limit(s.horse_media_page);
  const rows = (data ?? []) as (Omit<Media, "url"> & { bucket: string })[];
  const links = new Map<string, string>();
  for (const bucket of ["photos", "records"]) {
    const paths = rows.filter((r) => r.bucket === bucket).map((r) => r.path);
    if (!paths.length) continue;
    const signed = await sb.storage.from(bucket).createSignedUrls(paths, LINK_SECONDS);
    for (const x of signed.data ?? []) if (x.path && x.signedUrl) links.set(x.path, x.signedUrl);
  }
  return { error: Boolean(error), media: rows.map((r) => ({ ...r, url: links.get(r.path) ?? null })) as Media[], photoMb: s.horse_photo_max_mb, videoMb: s.horse_video_max_mb };
}
