"use client";
import { carry, type Frame, type Track } from "../domain/run-clock";
import { decodeYolox, gatesWithSpread, pickHorse, type BarrelGates, type GateRow } from "../domain/barrel-gates";

import { need } from "@core/data/need";

const SHOW_WAIT_MS = 300;
/** A hair past a frame's own time, so the video shows that frame and not the one before. */
const INTO_FRAME_S = 0.001;
const COLORS = 3, BYTES_PER_PIXEL = 4;
/** The video width the distances in pickHorse were tuned at. */
const TUNED_WIDTH = 640;
// Finds the horse on the frames near each tapped barrel with a small horse detector that runs in this browser
// (YOLOX-Tiny, Apache-2.0, ONNX Runtime Web, MIT). Nothing is uploaded. Only about 5 s of frames per barrel
// are looked at, one real frame at a time (the video is moved to each frame's own timestamp), at full size,
// in a square around the horse. The math that turns boxes into entrance/exit times is domain/barrel-gates.ts.

const MODEL_URL = "/models/yolox_tiny.onnx"; // github.com/Megvii-BaseDetection/YOLOX release 0.1.1rc0, Apache-2.0
const SIZE = 416; // the model's input
const WINDOW_S = 2.5; // each side of the tapped frame

type Ort = typeof import("onnxruntime-web");
type Session = import("onnxruntime-web").InferenceSession;
let session: Promise<{ ort: Ort; s: Session }> | null = null;

function loadDetector() {
  if (!session) {
    session = (async () => {
      const ort = await import("onnxruntime-web");
      ort.env.wasm.wasmPaths = "/ort/";
      if (typeof crossOriginIsolated === "undefined" || !crossOriginIsolated) ort.env.wasm.numThreads = 1;
      const s = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"] });
      return { ort, s };
    })();
    session.catch(() => { session = null; });
  }
  return session;
}

type RVFC = (cb: (now: number, meta: { mediaTime: number }) => void) => number;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Moves the video to t and waits until that frame is painted. Returns the painted frame's own time when the
 * browser tells it (so a slow device can't hand back the previous frame), otherwise null. */
async function showFrame(v: HTMLVideoElement, t: number): Promise<number | null> {
  const shown = "requestVideoFrameCallback" in v
    ? new Promise<number | null>((r) => (v as unknown as { requestVideoFrameCallback: RVFC }).requestVideoFrameCallback((_n, m) => r(m?.mediaTime ?? null)))
    : Promise.resolve(null);
  await new Promise<void>((resolve, reject) => {
    v.addEventListener("seeked", () => resolve(), { once: true });
    v.addEventListener("error", () => reject(new Error("The video stopped while finding the barrels.")), { once: true });
    v.currentTime = t;
  });
  return Promise.race([shown, sleep(SHOW_WAIT_MS).then(() => null)]);
}

export type BarrelMarkN = { frame: number; p: { x: number; y: number } }; // p in analysis pixels (w x h)
export type BarrelResult = BarrelGates & { frame: number };

export async function barrelGates(
  src: string, frames: Frame[], tr: Track, w: number, h: number, marks: (BarrelMarkN | null)[],
  onProgress?: (share: number) => void, signal?: AbortSignal,
): Promise<(BarrelResult | null)[]> {
  const todo = marks.filter(Boolean).length;
  if (!todo) return marks.map(() => null);
  const { ort, s } = await loadDetector();
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = src;
  v.setAttribute("aria-hidden", "true");
  Object.assign(v.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: "0", pointerEvents: "none" });
  document.body.appendChild(v);
  try {
    await new Promise<void>((resolve, reject) => {
      v.addEventListener("loadeddata", () => resolve(), { once: true });
      v.addEventListener("error", () => reject(new Error("This video couldn't be opened again to find the barrels.")), { once: true });
    });
    const vw = v.videoWidth, vh = v.videoHeight, side = Math.min(vw, vh), sx = vw / w, sy = vh / h;
    const canvas = document.createElement("canvas");
    canvas.width = SIZE; canvas.height = SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("This browser can't make pictures. Try another browser.");
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    const input = new Float32Array(COLORS * SIZE * SIZE);
    const out: (BarrelResult | null)[] = [];
    // what each barrel was timed from, for checking a result against the hand-timed key (read in the browser console)
    const seen: { tap: number; rows: (GateRow & { painted: number | null })[] }[] = [];
    (globalThis as unknown as { __barrelRows?: typeof seen }).__barrelRows = seen;
    let done = 0;
    for (const m of marks) {
      if (!m) { out.push(null); continue; }
      const t0 = need(frames[m.frame], "frames[m.frame]").t;
      let lo = m.frame, hi = m.frame;
      while (lo > 1 && t0 - need(frames[lo - 1], "frames[lo - 1]").t <= WINDOW_S) lo--;
      while (hi < frames.length - 1 && need(frames[hi + 1], "frames[hi + 1]").t - t0 <= WINDOW_S) hi++;
      const P = carry(tr.motions, m.frame, m.p, lo, hi);
      const rows: (GateRow & { painted: number | null })[] = [];
      seen.push({ tap: t0, rows });
      let prev: { cx: number; cy: number } | null = null;
      for (let i = lo; i <= hi; i++) {
        if (signal?.aborted) throw new Error("Stopped.");
        const bp = P.get(i);
        if (!bp) continue;
        const bx = bp.x * sx;
        const painted = await showFrame(v, need(frames[i], "frames[i]").t + INTO_FRAME_S);
        // a different frame was painted than the one asked for: skip it rather than time it wrong
        if (painted != null && i > 0 && Math.abs(painted - need(frames[i], "frames[i]").t) > (need(frames[i], "frames[i]").t - need(frames[i - 1], "frames[i - 1]").t) / 2) continue;
        const detect = async (cx: number, cy: number) => {
          const x0 = Math.max(0, Math.min(vw - side, Math.round(cx - side / 2)));
          const y0 = Math.max(0, Math.min(vh - side, Math.round(cy - side / 2)));
          ctx.drawImage(v, x0, y0, side, side, 0, 0, SIZE, SIZE);
          const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
          for (let k = 0, n = SIZE * SIZE; k < n; k++) { // BGR, 0-255, channels first
            input[k] = px[k * BYTES_PER_PIXEL + 2] ?? 0; input[n + k] = px[k * BYTES_PER_PIXEL + 1] ?? 0; input[2 * n + k] = px[k * BYTES_PER_PIXEL] ?? 0;
          }
          const res = await s.run({ [need(s.inputNames[0], "model input name")]: new ort.Tensor("float32", input, [1, COLORS, SIZE, SIZE]) });
          const k = side / SIZE;
          return decodeYolox(need(res[(s.outputNames[0] ?? "")], "res[(s.outputNames[0] ?? \"\")]").data as Float32Array, SIZE).map((b) => ({ ...b, x0: b.x0 * k + x0, x1: b.x1 * k + x0, y0: b.y0 * k + y0, y1: b.y1 * k + y0 }));
        };
        let boxes = await detect(prev ? prev.cx : bx, prev ? prev.cy : bp.y * sy);
        if (!boxes.length && prev) boxes = await detect(bx, bp.y * sy); // lost it: look around the barrel again
        const pick = pickHorse(boxes, prev?.cx ?? null, vw / TUNED_WIDTH);
        if (pick) {
          rows.push({ i, t: need(frames[i], "frames[i]").t, L: pick.x0 - bx, R: pick.x1 - bx, painted });
          prev = { cx: (pick.x0 + pick.x1) / 2, cy: (pick.y0 + pick.y1) / 2 };
        }
        onProgress?.((done + (i - lo + 1) / (hi - lo + 1)) / todo);
      }
      done++;
      const g = gatesWithSpread(rows, t0, vw / 100); // ± includes a barrel spot tapped 1% of the width to either side
      let frame = m.frame;
      if (g.entrance) { frame = lo; while (frame + 1 <= hi && need(frames[frame + 1], "frames[frame + 1]").t <= g.entrance.t) frame++; }
      out.push({ ...g, frame });
    }
    return out;
  } finally {
    v.pause();
    v.removeAttribute("src"); v.load();
    v.remove();
  }
}
