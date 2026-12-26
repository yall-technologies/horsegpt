import { longDate } from "@/lib/care-dates";
import { formatMs } from "@/lib/tools/runs";
import { blurAt, clockAt, coverCrop, SHAPES, toClip } from "../../domain/reel";
import type { ReelLook, ReelRun, RunEdit } from "./types";
import { MS_PER_SECOND } from "../../domain/units";

// The dark box behind words, in letter heights.
const MARGINS_ACROSS = 4, BOX_PAD = 0.8, BOX_UP = 0.7, BOX_TALL = 1.4, LINES_APART = 1.1;
// Where the words on the best time card go, measured from the big time.
const ABOVE_TIME = 1.4, BELOW_TIME = 0.8, RUN_LINES_FROM = 1.4;

// Paints the clip's pictures. The preview and the finished clip use the same code.
const DARK = "#1d1b18";
const LIGHT = "#ffffff";
const BACKING = "rgba(0, 0, 0, 0.55)";
const PATCH_CELLS = 6; // the face is shrunk to this many dots across, then stretched back
// Text sizes and places, as shares of the clip's width.
const TIME_SIZE = 0.11, LINE_SIZE = 0.045, BRAND_SIZE = 0.032, CARD_TIME_SIZE = 0.17, MARGIN = 0.04, LINE_GAP = 1.35;

function text(ctx: CanvasRenderingContext2D, words: string, y: number, size: number, bold: boolean, backed: boolean) {
  const w = ctx.canvas.width, px = size * w, most = w * (1 - MARGIN * MARGINS_ACROSS);
  ctx.font = `${bold ? "700" : "500"} ${px}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (backed) {
    const box = Math.min(ctx.measureText(words).width, most) + px * BOX_PAD;
    ctx.fillStyle = BACKING;
    ctx.fillRect((w - box) / 2, y - px * BOX_UP, box, px * BOX_TALL);
  }
  ctx.fillStyle = LIGHT;
  ctx.fillText(words, w / 2, y, most);
}

/** A round patch that can't be read. Done by shrinking and stretching, which every phone browser can do. */
function blur(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const small = document.createElement("canvas");
  small.width = PATCH_CELLS;
  small.height = PATCH_CELLS;
  const s = small.getContext("2d");
  if (!s) throw new Error("This browser can't blur a picture, so no clip was made.");
  s.drawImage(ctx.canvas, x - r, y - r, r * 2, r * 2, 0, 0, PATCH_CELLS, PATCH_CELLS);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(small, x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

const lines = (run: ReelRun, look: ReelLook) => [look.name ? run.horseName : null, look.date ? longDate(run.runOn) : null, look.arena ? run.arena : null]
  .filter((l): l is string => Boolean(l));

function brand(ctx: CanvasRenderingContext2D) {
  text(ctx, "HorseGPT", ctx.canvas.height - ctx.canvas.width * MARGIN, BRAND_SIZE, true, true);
}

/** One picture of a run: the video filling the frame, the blur, the running time and the lines of words. */
export function drawRun(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, run: ReelRun, look: ReelLook, edit: RunEdit) {
  const { width, height } = SHAPES[look.shape], w = video.videoWidth, h = video.videoHeight;
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, width, height);
  if (!w || !h) return;
  const crop = coverCrop(w, h, width, height, edit.position);
  ctx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
  const atMs = video.currentTime * MS_PER_SECOND;
  const spot = blurAt(edit.spots, atMs);
  if (spot) {
    const p = toClip(spot, crop, w, h, width, height);
    blur(ctx, p.x, p.y, edit.blurSize * width);
  }
  const clock = look.time ? clockAt(atMs, run.startMs, run.finishMs) : null;
  if (clock !== null) text(ctx, formatMs(clock), width * TIME_SIZE, TIME_SIZE, true, true);
  const all = lines(run, look);
  const bottom = height - width * (MARGIN + BRAND_SIZE * 2);
  all.forEach((l, i) => text(ctx, l, bottom - (all.length - 1 - i) * LINE_SIZE * LINE_GAP * LINES_APART * width, LINE_SIZE, i === 0, true));
  brand(ctx);
}

/** The last picture: the best time in the clip. */
export function drawCard(ctx: CanvasRenderingContext2D, best: { run: ReelRun; ms: number; official: boolean }, look: ReelLook) {
  const { width, height } = SHAPES[look.shape];
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, width, height);
  const mid = height / 2;
  text(ctx, "Best time", mid - width * CARD_TIME_SIZE, LINE_SIZE * ABOVE_TIME, false, false);
  text(ctx, formatMs(best.ms), mid, CARD_TIME_SIZE, true, false);
  text(ctx, best.official ? "Official time" : "Time from the video", mid + width * CARD_TIME_SIZE * BELOW_TIME, LINE_SIZE, false, false);
  lines(best.run, look).forEach((l, i) => text(ctx, l, mid + width * (CARD_TIME_SIZE * RUN_LINES_FROM + i * LINE_SIZE * LINE_GAP), LINE_SIZE, i === 0, false));
  brand(ctx);
}
