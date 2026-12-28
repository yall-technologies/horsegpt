"use client";
import { greyArea, type Frame } from "../domain/run-clock";

import { need } from "@core/data/need";

const SHRINK_MOST = 4, HALF = 0.5;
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
    // Shrinking a 720p or 1080p frame straight to 320 wide makes the browser skip most pixels (it samples, it
    // doesn't average), and the horse's edge then flickers from frame to frame: on a real run that
    // lost the start crossing. So we draw the frame k times bigger (k up to 4, never bigger than the video) and
    // average each k x k block ourselves: every source pixel counts, the same as a proper "area" shrink.
    const k = Math.max(1, Math.min(SHRINK_MOST, Math.floor(v.videoWidth / w)));
    const canvas = document.createElement("canvas");
    canvas.width = w * k; canvas.height = h * k;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This browser can't make pictures. Try another browser.");
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    const frames: Frame[] = [];
    let lastPresented = -1, skipped = 0;
    const duration = v.duration;
    // The first frame is already on screen when the video loads, and some browsers (Chrome's phone mode in tests,
    // Dec 16) never report it again once playing, so the run clock lost frame 1. Take it now; if the browser does
    // report it again it has the same time and is skipped below.
    ctx.drawImage(v, 0, 0, w * k, h * k);
    frames.push({ t: v.currentTime, g: greyArea(ctx.getImageData(0, 0, w * k, h * k).data, w, h, k) });
    await new Promise<void>((resolve, reject) => {
      const rvfc = (v as unknown as { requestVideoFrameCallback: RVFC }).requestVideoFrameCallback.bind(v);
      const onFrame = (_now: number, meta: VideoFrameMeta) => {
        if (signal?.aborted) { v.pause(); reject(new Error("Stopped.")); return; }
        if (lastPresented >= 0 && meta.presentedFrames > lastPresented + 1) skipped += meta.presentedFrames - lastPresented - 1;
        lastPresented = meta.presentedFrames;
        const prevT = frames.length ? need(frames[frames.length - 1], "frames[frames.length - 1]").t : -1;
        if (meta.mediaTime > prevT) {
          ctx.drawImage(v, 0, 0, w * k, h * k);
          frames.push({ t: meta.mediaTime, g: greyArea(ctx.getImageData(0, 0, w * k, h * k).data, w, h, k) });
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
    // if the file's first frame isn't at 0 s, the frame taken on load is that same first frame under the wrong time
    if (frames.length > 2 && need(frames[1], "frames[1]").t - need(frames[0], "frames[0]").t < HALF * (need(frames[2], "frames[2]").t - need(frames[1], "frames[1]").t)) frames.shift();
    return { frames, w, h, skipped, duration };
  } finally {
    v.pause();
    v.removeAttribute("src"); v.load();
    v.remove();
  }
}
