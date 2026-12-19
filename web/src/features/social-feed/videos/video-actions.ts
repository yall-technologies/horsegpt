"use server";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { recordWatch, saveVideo, visibleVideoIds } from "./video-data";

export type VideoState = { error?: string };
const num = (f: FormData, k: string) => { const v = Number(f.get(k)); return Number.isFinite(v) ? v : null; };
const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;

export async function saveVideoAction(_: VideoState, f: FormData): Promise<VideoState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const path = String(f.get("media_path") ?? "");
  if (!path.startsWith(`${me.userId}/videos/`)) return { error: "Pick a video first." };
  const remix = String(f.get("remix_of") ?? "");
  const track = String(f.get("audio_track_id") ?? "");
  const r = await saveVideo({
    media_path: path, title: txt(f, "title"), duration_seconds: Math.max(1, Math.round(num(f, "duration_seconds") ?? 0)),
    orientation: ["portrait", "landscape", "square"].includes(String(f.get("orientation"))) ? String(f.get("orientation")) : "portrait",
    trim_start: num(f, "trim_start") ?? 0, trim_end: num(f, "trim_end") || null, speed: num(f, "speed") ?? 1,
    overlay_text: txt(f, "overlay_text"), captions_vtt: txt(f, "captions_vtt"),
    audio_track_id: isUuid(track) ? track : null, remix_of: isUuid(remix) ? remix : null,
  });
  if (!r.ok) return { error: r.error };
  redirect(`/videos/${r.id}`);
}

// Called by the player when someone pauses or reaches the end (once per play).
export async function watchAction(id: string, seconds: number, finished: boolean): Promise<void> {
  if (!isUuid(id) || !(await getMe())) return;
  await recordWatch(id, Math.max(0, Math.round(seconds)), finished);
}

// The offline list asks which saved videos are still visible; null means "couldn't check" (keep them all).
export async function stillVisibleAction(ids: string[]): Promise<string[] | null> {
  const clean = ids.filter(isUuid);
  if (!clean.length || !(await getMe())) return null;
  return visibleVideoIds(clean);
}
