"use client";
import { withoutLocation } from "@core/photos/strip-location";
import { supabaseBrowser } from "@core/supabase/client";
import { FRAME_MAX_PX, IMAGE_MAX_BYTES, PHOTO_MAX_PX } from "@/lib/vision/kinds";

// Everything here runs on the phone or laptop: frames are taken from the video IN THE BROWSER (a hidden
// <video> seeks to each moment and draws it on a canvas, made smaller, as a JPEG), so only small still
// pictures ever go to the AI. The original video goes straight to the member's private folder, with progress.

export type Picture = { data: string; atMs: number | null }; // data = base64 JPEG (no "data:" prefix)

export const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
export const VIDEO_MAX_BYTES = 500 * 1024 * 1024; // the "records" bucket's limit

export function videoProblem(f: File): string | null {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const okType = VIDEO_TYPES.includes(f.type) || (!f.type && (ext === "mp4" || ext === "mov"));
  if (!okType) return "Use an MP4 or MOV video (what phones record).";
  if (f.size > VIDEO_MAX_BYTES) return "That video is over 500 MB. Trim it to the part you want feedback on and try again.";
  return null;
}

function toJpeg(source: CanvasImageSource, w: number, h: number, maxPx: number): string {
  const scale = Math.min(1, maxPx / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't make pictures. Try another browser.");
  ctx.drawImage(source, 0, 0, cw, ch);
  let q = 0.8;
  let url = canvas.toDataURL("image/jpeg", q);
  while (url.length * 0.75 > IMAGE_MAX_BYTES && q > 0.4) { q -= 0.15; url = canvas.toDataURL("image/jpeg", q); }
  return url.slice(url.indexOf(",") + 1);
}

/** N moments spread evenly through the video, skipping the very first and last bit. */
export function evenTimes(durationS: number, n: number): number[] {
  if (!Number.isFinite(durationS) || durationS <= 0) return [0];
  const count = Math.max(1, Math.min(n, Math.floor(durationS * 10)));
  return Array.from({ length: count }, (_, i) => Math.round(((i + 0.5) / count) * durationS * 1000));
}

function once(el: HTMLMediaElement, ev: string, ms = 15000) {
  return new Promise<void>((resolve, reject) => {
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("This video couldn't be opened here. Try an MP4 from your phone's camera.")); };
    const t = window.setTimeout(fail, ms);
    const cleanup = () => { window.clearTimeout(t); el.removeEventListener(ev, done); el.removeEventListener("error", fail); };
    el.addEventListener(ev, done, { once: true });
    el.addEventListener("error", fail, { once: true });
  });
}

/** Opens a video file in a hidden player and reports its length in seconds. */
export async function videoDuration(src: string): Promise<number> {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "metadata"; v.src = src;
  await once(v, "loadedmetadata");
  let d = v.duration;
  if (!Number.isFinite(d)) { v.currentTime = 1e7; await once(v, "seeked").catch(() => {}); d = v.duration; }
  v.removeAttribute("src"); v.load();
  return Number.isFinite(d) ? d : 0;
}

/** Takes a still JPEG at each time (ms) from the video at src. */
export async function extractFrames(src: string, timesMs: number[], onStep?: (done: number) => void): Promise<Picture[]> {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous"; v.src = src;
  await once(v, "loadeddata");
  const out: Picture[] = [];
  for (const [i, t] of timesMs.entries()) {
    const target = Math.min(t / 1000, Math.max(0, (v.duration || t / 1000) - 0.05));
    if (Math.abs(v.currentTime - target) > 0.01) { v.currentTime = target; await once(v, "seeked"); }
    if (!v.videoWidth) throw new Error("This video couldn't be read here. Try an MP4 from your phone's camera.");
    out.push({ data: toJpeg(v, v.videoWidth, v.videoHeight, FRAME_MAX_PX), atMs: Math.round(target * 1000) });
    onStep?.(i + 1);
  }
  v.removeAttribute("src"); v.load();
  return out;
}

/** Makes a photo smaller on the phone (a JPEG of at most PHOTO_MAX_PX on its longest side). */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error(`${file.name} couldn't be opened here. Take the photo again, or save it as a JPEG.`); });
    return toJpeg(img, img.naturalWidth, img.naturalHeight, PHOTO_MAX_PX);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Sends the original video to the member's private folder, reporting progress (0-1). Returns its path. */
export async function uploadVideo(file: File, onProgress: (p: number) => void, signal?: AbortSignal): Promise<string> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getSession();
  const session = data.session;
  if (!session) throw new Error("Sign in again to send the video.");
  const ext = (file.type === "video/quicktime" || /\.mov$/i.test(file.name)) ? "mov" : "mp4";
  const path = `${session.user.id}/video/${crypto.randomUUID()}.${ext}`;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const clean = await withoutLocation(file);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${base}/storage/v1/object/records/${path.split("/").map(encodeURIComponent).join("/")}`);
    xhr.setRequestHeader("Authorization", `Bearer ${session.access_token}`);
    xhr.setRequestHeader("apikey", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", ext === "mov" ? "video/quicktime" : "video/mp4");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress(1); resolve(); return; }
      reject(new Error(xhr.status === 413 ? "That video is too big to send. Trim it and try again." : /not found/i.test(xhr.responseText) ? "Video storage isn't switched on yet, so nothing was sent." : "The video didn't send. Check your signal and try again."));
    };
    xhr.onerror = () => reject(new Error("The video didn't send. Check your signal and try again."));
    xhr.onabort = () => reject(new Error("Stopped."));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(clean);
  });
  return path;
}

/** Posts the pictures for one AI look. Returns the review id (and the training log id for a saved ride). */
export async function requestReview(body: Record<string, unknown>): Promise<{ id: string; logId: string | null }> {
  if (!navigator.onLine) throw new Error("No signal. Your pictures are still here: try again when you have signal.");
  const res = await fetch("/api/vision/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data as { id: string; logId: string | null };
}
