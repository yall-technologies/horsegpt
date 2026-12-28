// The math for a short clip of runs: which part of each video to use, how the picture is cropped, what the
// clock says, and where the blur over a face goes. Pure, unit-tested.

export const CLIP_PAD_MS = 1500;
/** A second tap this close in time moves the blur spot instead of adding one. */
export const SAME_MOMENT_MS = 100;
export const SHAPES = { tall: { width: 1080, height: 1920, name: "Tall (9:16)" }, square: { width: 1080, height: 1080, name: "Square (1:1)" } } as const;
export type Shape = keyof typeof SHAPES;
const MIME_TYPES = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

/** The part of a video to use. toMs null means to the end of the video. */
export function clipRange(startMs: number | null, finishMs: number | null): { fromMs: number; toMs: number | null } {
  if (startMs === null || finishMs === null || finishMs <= startMs) return { fromMs: 0, toMs: null };
  return { fromMs: Math.max(0, startMs - CLIP_PAD_MS), toMs: finishMs + CLIP_PAD_MS };
}

export type Crop = { sx: number; sy: number; sw: number; sh: number };
/** The part of the video picture that fills the clip. position: 0 keeps the left edge, 1 the right edge. */
export function coverCrop(srcW: number, srcH: number, outW: number, outH: number, position: number): Crop {
  const scale = Math.max(outW / srcW, outH / srcH);
  const sw = outW / scale, sh = outH / scale;
  return { sx: (srcW - sw) * Math.min(1, Math.max(0, position)), sy: (srcH - sh) / 2, sw, sh };
}

export type Point = { x: number; y: number };
/** A point on the clip (shares of its width and height) as shares of the video picture. */
export function toSource(p: Point, crop: Crop, srcW: number, srcH: number): Point {
  return { x: (crop.sx + p.x * crop.sw) / srcW, y: (crop.sy + p.y * crop.sh) / srcH };
}
/** A point on the video picture (shares) as pixels on the clip. */
export function toClip(p: Point, crop: Crop, srcW: number, srcH: number, outW: number, outH: number): Point {
  return { x: ((p.x * srcW - crop.sx) / crop.sw) * outW, y: ((p.y * srcH - crop.sy) / crop.sh) * outH };
}

export type BlurSpot = Point & { atMs: number };
export function addSpot(spots: BlurSpot[], spot: BlurSpot): BlurSpot[] {
  return [...spots.filter((s) => Math.abs(s.atMs - spot.atMs) > SAME_MOMENT_MS), spot].sort((a, b) => a.atMs - b.atMs);
}

/** Where the blur is at a moment: on straight lines between the taps, and held at the first and last tap outside them. */
export function blurAt(spots: BlurSpot[], atMs: number): Point | null {
  const sorted = [...spots].sort((a, b) => a.atMs - b.atMs);
  const after = sorted.findIndex((s) => s.atMs >= atMs);
  const next = sorted[after], prev = sorted[after - 1];
  if (after === -1) {
    const last = sorted[sorted.length - 1];
    return last ? { x: last.x, y: last.y } : null;
  }
  if (!next) return null;
  if (!prev) return { x: next.x, y: next.y };
  const k = (atMs - prev.atMs) / (next.atMs - prev.atMs || 1);
  return { x: prev.x + (next.x - prev.x) * k, y: prev.y + (next.y - prev.y) * k };
}

/** The running time to show on a picture: 0 before the start, the run's time after the finish. */
export function clockAt(videoMs: number, startMs: number | null, finishMs: number | null): number | null {
  if (startMs === null || finishMs === null || finishMs <= startMs) return null;
  return Math.min(Math.max(videoMs - startMs, 0), finishMs - startMs);
}

export type TimedRun = { pattern: string; official_ms: number | null; video_ms: number | null };
/** The fastest of the runs for the closing card. None when the patterns differ, since those times don't compare. */
export function bestOf<T extends TimedRun>(runs: T[]): { run: T; ms: number; official: boolean } | null {
  if (new Set(runs.map((r) => r.pattern)).size !== 1) return null;
  const timed = runs.flatMap((run) => {
    const ms = run.official_ms ?? run.video_ms;
    return ms === null ? [] : [{ run, ms, official: run.official_ms !== null }];
  });
  return timed.sort((a, b) => a.ms - b.ms)[0] ?? null;
}

export function clipType(supported: (type: string) => boolean): { mime: string; ext: "mp4" | "webm" } | null {
  const mime = MIME_TYPES.find(supported);
  return mime ? { mime, ext: mime.startsWith("video/mp4") ? "mp4" : "webm" } : null;
}
