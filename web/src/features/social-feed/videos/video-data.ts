import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { SIGNED_URL_SECONDS } from "../config/caps";
import { SOCIAL_BUCKET } from "../feed/social-data";

// S14 videos (change file 20261219111300). Rows come through row security; only those rows' files get signed.
export type FeedVideo = { id: string; owner_id: string; owner_name: string | null; title: string | null; media_path: string; duration_seconds: number; orientation: string; remixes: number; url?: string | null };
export type Video = {
  id: string; owner_id: string; title: string | null; media_path: string; duration_seconds: number; trim_start: number; trim_end: number | null;
  speed: number; overlay_text: string | null; captions_vtt: string | null; remix_of: string | null; url: string | null;
  audio_tracks: { title: string; audio_url: string } | null; video_chapters: { at_seconds: number; title: string }[];
};
export type Track = { id: string; title: string; artist: string | null };
export type Stats = { views: number; viewers: number; avg_watch: number; finish_rate: number; remixes: number };
export type VideoDone = { ok: true; id?: string } | { ok: false; error: string };

async function sign(paths: string[]): Promise<Map<string, string>> {
  const svc = supabaseService();
  if (!svc || !paths.length) return new Map();
  const { data } = await svc.storage.from(SOCIAL_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as [string, string]] : [])));
}

export async function videoFeed(kind: "short" | "long" | null, limit: number): Promise<Loaded<FeedVideo>> {
  const sb = await supabaseServer();
  const r = await loadRows<FeedVideo>(sb.rpc("videos_feed", { p_kind: kind, p_limit: limit }));
  const urls = await sign(r.rows.map((v) => v.media_path));
  return { ...r, rows: r.rows.map((v) => ({ ...v, url: urls.get(v.media_path) ?? null })) };
}

export async function video(id: string): Promise<Video | null> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Video, "url">>(sb.from("videos")
    .select("id,owner_id,title,media_path,duration_seconds,trim_start,trim_end,speed,overlay_text,captions_vtt,remix_of,audio_tracks(title,audio_url),video_chapters(at_seconds,title)")
    .eq("id", id).limit(1));
  const v = r.rows[0];
  if (!v) return null;
  const urls = await sign([v.media_path]);
  return { ...v, trim_start: Number(v.trim_start), trim_end: v.trim_end === null ? null : Number(v.trim_end), speed: Number(v.speed), url: urls.get(v.media_path) ?? null };
}

export async function tracks(): Promise<Track[]> {
  const sb = await supabaseServer();
  return (await loadRows<Track>(sb.from("audio_tracks").select("id,title,artist").order("title"))).rows;
}
export async function stats(id: string): Promise<Stats | null> {
  const sb = await supabaseServer();
  return (await loadRows<Stats>(sb.rpc("video_stats", { p_video: id }))).rows[0] ?? null;
}

export async function saveVideo(v: Record<string, string | number | null>): Promise<VideoDone> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("videos").insert(v).select("id").single();
  if (!error) return { ok: true, id: (data as { id: string }).id };
  const m = error.message ?? "";
  return { ok: false, error: isMissing(error) ? "Videos aren't switched on yet." : /HG_TOO_LONG/.test(m) ? m.replace(/^.*HG_TOO_LONG: /, "").replace(/^v/, "V") + "." : /HG_OFF/.test(m) ? "Remix is switched off right now." : "That didn't save. Check the edit and try again." };
}
export async function recordWatch(id: string, seconds: number, finished: boolean): Promise<void> {
  const sb = await supabaseServer();
  await sb.from("watch_events").insert({ video_id: id, watched_seconds: seconds, finished });
}
/** Of these saved videos, the ones this member can still see (row security decides). */
export async function visibleVideoIds(ids: string[]): Promise<string[] | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("videos").select("id").in("id", ids);
  return error ? null : ((data ?? []) as { id: string }[]).map((r) => r.id);
}
