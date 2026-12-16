"use client";
import type { Frame } from "@/lib/vision/run-clock";

// Reads EVERY real frame of a video on the phone or laptop, small and grey, each with the time the video file
// gives it (requestVideoFrameCallback's mediaTime = the frame's own timestamp). The video plays once, muted, at
// normal speed so no frame is skipped. Nothing is uploaded.

export const ANALYSIS_W = 320;

type VideoFrameMeta = { mediaTime: number; presentedFrames: number };
type RVFC = (cb: (now: number, meta: VideoFrameMeta) => void) => number;

export function canReadFrames(): boolean {
  return typeof HTMLVideoElement !== "undefined" && "requestVideoFrameCallback" in HTMLVideoElement.prototype;
}

export async function readFrames(src: string, onProgress?: (share: number) => void, signal?: AbortSignal): Promise<{ frames: Frame[]; w: number; h: number; skipped: number; duration: number }> {
  if (!canReadFrames()) throw new Error("This browser can't read a video frame by frame. Use Chrome, Safari or Edge from the last two years.");
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
  // some phones only play a video that is on the page: keep it there, invisible
  v.setAttribute("aria-hidden", "true");
  Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: "0", pointerEvents: "none" });
  document.body.appendChild(v);
  try {
    await new Promise<void>((resolve, reject) => {
      v.addEventListener("loadeddata", () => resolve(), { once: true });
      v.addEventListener("error", () => reject(new Error("This video couldn't be opened here. Try the original from your phone's camera.")), { once: true });
    });
    const w = ANALYSIS_W;
    const h = Math.max(2, Math.round((v.videoHeight / v.videoWidth) * w / 2) * 2);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This browser can't make pictures. Try another browser.");
    const frames: Frame[] = [];
    let lastPresented = -1, skipped = 0;
    const duration = v.duration;
    await new Promise<void>((resolve, reject) => {
      const rvfc = (v as unknown as { requestVideoFrameCallback: RVFC }).requestVideoFrameCallback.bind(v);
      const onFrame = (_now: number, meta: VideoFrameMeta) => {
        if (signal?.aborted) { v.pause(); reject(new Error("Stopped.")); return; }
        if (lastPresented >= 0 && meta.presentedFrames > lastPresented + 1) skipped += meta.presentedFrames - lastPresented - 1;
        lastPresented = meta.presentedFrames;
        const prevT = frames.length ? frames[frames.length - 1].t : -1;
        if (meta.mediaTime > prevT) {
          ctx.drawImage(v, 0, 0, w, h);
          const px = ctx.getImageData(0, 0, w, h).data;
          const g = new Uint8Array(w * h);
          for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
          frames.push({ t: meta.mediaTime, g });
        }
        if (Number.isFinite(duration) && duration > 0) onProgress?.(Math.min(1, meta.mediaTime / duration));
        if (!v.ended) rvfc(onFrame);
      };
      rvfc(onFrame);
      v.addEventListener("ended", () => resolve(), { once: true });
      v.addEventListener("error", () => reject(new Error("The video stopped playing part way. Try again.")), { once: true });
      v.play().catch(() => reject(new Error("The video wouldn't play here. Tap Read the video again.")));
    });
    onProgress?.(1);
    return { frames, w, h, skipped, duration };
  } finally {
    v.pause();
    v.removeAttribute("src"); v.load();
    v.remove();
  }
}
