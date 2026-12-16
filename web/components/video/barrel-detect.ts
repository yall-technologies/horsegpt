"use client";
import { carry, type Frame, type Track } from "@/lib/vision/run-clock";
import { decodeYolox, gatesFromRows, pickHorse, type BarrelGates, type GateRow } from "@/lib/vision/barrel-gates";

// Finds the horse on the frames near each tapped barrel with a small horse detector that runs in this browser
// (YOLOX-Tiny, Apache-2.0, ONNX Runtime Web, MIT). Nothing is uploaded. Only about 5 s of frames per barrel
// are looked at, one real frame at a time (the video is moved to each frame's own timestamp), at full size,
// in a square around the horse. The math that turns boxes into entrance/exit times is lib/vision/barrel-gates.ts.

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

type RVFC = (cb: () => void) => number;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function showFrame(v: HTMLVideoElement, t: number) {
  const shown = "requestVideoFrameCallback" in v
    ? new Promise<void>((r) => (v as unknown as { requestVideoFrameCallback: RVFC }).requestVideoFrameCallback(() => r()))
    : Promise.resolve();
  await new Promise<void>((resolve, reject) => {
    v.addEventListener("seeked", () => resolve(), { once: true });
    v.addEventListener("error", () => reject(new Error("The video stopped while finding the barrels.")), { once: true });
    v.currentTime = t;
  });
  await Promise.race([shown, sleep(150)]);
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
    const input = new Float32Array(3 * SIZE * SIZE);
    const out: (BarrelResult | null)[] = [];
    let done = 0;
    for (const m of marks) {
      if (!m) { out.push(null); continue; }
      const t0 = frames[m.frame].t;
      let lo = m.frame, hi = m.frame;
      while (lo > 1 && t0 - frames[lo - 1].t <= WINDOW_S) lo--;
      while (hi < frames.length - 1 && frames[hi + 1].t - t0 <= WINDOW_S) hi++;
      const P = carry(tr.motions, m.frame, m.p, lo, hi);
      const rows: GateRow[] = [];
      let prev: { cx: number; cy: number } | null = null;
      for (let i = lo; i <= hi; i++) {
        if (signal?.aborted) throw new Error("Stopped.");
        const bp = P.get(i);
        if (!bp) continue;
        const bx = bp.x * sx;
        await showFrame(v, frames[i].t + 0.001);
        const detect = async (cx: number, cy: number) => {
          const x0 = Math.max(0, Math.min(vw - side, Math.round(cx - side / 2)));
          const y0 = Math.max(0, Math.min(vh - side, Math.round(cy - side / 2)));
          ctx.drawImage(v, x0, y0, side, side, 0, 0, SIZE, SIZE);
          const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
          for (let k = 0, n = SIZE * SIZE; k < n; k++) { // BGR, 0-255, channels first
            input[k] = px[k * 4 + 2]; input[n + k] = px[k * 4 + 1]; input[2 * n + k] = px[k * 4];
          }
          const res = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
          const k = side / SIZE;
          return decodeYolox(res[s.outputNames[0]].data as Float32Array, SIZE).map((b) => ({ ...b, x0: b.x0 * k + x0, x1: b.x1 * k + x0, y0: b.y0 * k + y0, y1: b.y1 * k + y0 }));
        };
        let boxes = await detect(prev ? prev.cx : bx, prev ? prev.cy : bp.y * sy);
        if (!boxes.length && prev) boxes = await detect(bx, bp.y * sy); // lost it: look around the barrel again
        const pick = pickHorse(boxes, prev?.cx ?? null, vw / 640);
        if (pick) {
          rows.push({ i, t: frames[i].t, L: pick.x0 - bx, R: pick.x1 - bx });
          prev = { cx: (pick.x0 + pick.x1) / 2, cy: (pick.y0 + pick.y1) / 2 };
        }
        onProgress?.((done + (i - lo + 1) / (hi - lo + 1)) / todo);
      }
      done++;
      const g = gatesFromRows(rows, t0);
      let frame = m.frame;
      if (g.entrance) { frame = lo; while (frame + 1 <= hi && frames[frame + 1].t <= g.entrance.t) frame++; }
      out.push({ ...g, frame });
    }
    return out;
  } finally {
    v.pause();
    v.removeAttribute("src"); v.load();
    v.remove();
  }
}
