import type { NewRun, RunMark } from "./run-types.ts";
import { BYTES_PER_MB } from "./units.ts";

const CENTER = 0.5;
// Rules for filming and adding videos: kinds of file, limits, the guide on the picture, and times marked by hand. Pure, unit-tested.

const MS = 1000;
const BUCKET_MAX_MB = 500; // the "records" bucket's limit
const LENGTH_SLACK_S = 1; // a recording stopped at the limit can read a moment over
const USUAL_FPS = 30;

export const VIDEO_MIME = { mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" } as const;
export type VideoExt = keyof typeof VIDEO_MIME;
const EXTS = Object.keys(VIDEO_MIME) as VideoExt[];

/** The kind of video file, or null when it is none we take. The type wins; the name is used only when there is no type. */
export function videoExt(type: string, name: string): VideoExt | null {
  const bare = type.split(";")[0]?.trim() ?? "";
  if (bare) return EXTS.find((e) => VIDEO_MIME[e] === bare) ?? null;
  const ending = name.split(".").pop()?.toLowerCase();
  return EXTS.find((e) => e === ending) ?? null;
}

/** The biggest file allowed, in bytes. 0 or nothing means only the storage limit holds. */
export const maxBytes = (maxMb = 0) => (maxMb > 0 ? Math.min(maxMb, BUCKET_MAX_MB) : BUCKET_MAX_MB) * BYTES_PER_MB;

export type VideoLimits = { maxMb?: number; maxSeconds?: number; seconds?: number };
/** Words for a video that is too big or too long, or null. The length is checked only when it is known. */
export function limitProblem(bytes: number, { maxMb, maxSeconds = 0, seconds }: VideoLimits = {}): string | null {
  if (bytes > maxBytes(maxMb)) return `That video is over ${maxBytes(maxMb) / BYTES_PER_MB} MB. Trim it to the run and try again.`;
  if (maxSeconds > 0 && seconds !== undefined && seconds > maxSeconds + LENGTH_SLACK_S) return `That video is longer than ${maxSeconds} seconds. Trim it to the run and try again.`;
  return null;
}

/** The first way of recording this phone can do: MP4 if it can, WebM if not. */
export function recorderType(can: (type: string) => boolean): string | null {
  return ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(can) ?? null;
}

/** True when the words heard include "go" on its own. */
export const saidGo = (heard: string) => /(^|[^a-z])go([^a-z]|$)/i.test(heard);

export type Spot = { x: number; y: number };
// The guide is drawn as seen from behind the timer line, in the middle: far things sit higher and smaller.
const VIEW_BACK_FT = 60;
const HORIZON = 0.3;
export const GUIDE_LINE_Y = 0.85;
const HALF_WIDTH_FT = 45;
const HALF_SPREAD = 0.45;

/** Where the turns of a pattern (feet across and into the arena) roughly fall on the picture, as shares of its width and height. */
export function guideSpots(turns: [number, number][]): Spot[] {
  const wide = Math.max(HALF_WIDTH_FT, ...turns.map(([x]) => Math.abs(x)));
  return turns.map(([x, y]) => {
    const near = VIEW_BACK_FT / (VIEW_BACK_FT + Math.max(0, y));
    return { x: CENTER + (x / wide) * HALF_SPREAD * near, y: HORIZON + (GUIDE_LINE_Y - HORIZON) * near };
  });
}

/** One step of the video in seconds, using 30 pictures a second when the rate is not known. */
export const frameStepS = (fps: number | null) => 1 / (fps && fps > 0 ? fps : USUAL_FPS);

export type HandTiming = Pick<NewRun, "fps" | "start_ms" | "finish_ms" | "video_ms" | "plus_minus_ms" | "marks">;
/** A start and finish a person picked on the video. Null unless the finish comes after the start. */
export function handTiming(startS: number, finishS: number, fps: number | null): HandTiming | null {
  const start_ms = Math.round(startS * MS), finish_ms = Math.round(finishS * MS);
  if (finish_ms <= start_ms) return null;
  const step = fps && fps > 0 ? MS / fps : null;
  const mark = (spot: string, at_ms: number): RunMark =>
    ({ part: "nose", spot, at_ms, plus_minus_ms: step === null ? null : Math.max(1, Math.round(step)), x: null, y: null, how: "hand" });
  return {
    fps, start_ms, finish_ms, video_ms: finish_ms - start_ms, plus_minus_ms: step === null ? null : Math.max(1, Math.round(Math.hypot(step, step))),
    marks: [mark("start", start_ms), mark("finish", finish_ms)],
  };
}
