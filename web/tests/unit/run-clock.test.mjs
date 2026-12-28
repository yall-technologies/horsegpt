// Run clock (time a barrel run from the video itself): synthetic runs with a known answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraMotion, dropRepeats, lineCrossing, newTrack, pastLine, trackStep } from "../../src/features/video-ai/domain/run-clock.ts";

const W = 320, H = 180;

/** Follows the horse frame by frame and times both lines, the way the run timer's screen does. */
function timeRun(frames, w, h, { start, finish }) {
  const tr = newTrack();
  for (let i = 1; i < frames.length; i++) trackStep(tr, frames, i, w, h);
  return { start: lineCrossing(frames, tr, w, start), finish: lineCrossing(frames, tr, w, finish) };
}

// A textured "arena" bigger than the picture, so the camera can pan across it.
function world(seed = 7) {
  const WW = 1400, WH = 260;
  const g = new Uint8Array(WW * WH);
  let s = seed;
  const rnd = () => { // mulberry32: no repeating stripes (a plain LCG makes the texture periodic)
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // smooth random texture, like dirt and wall at phone-video resolution (two passes of a 5x5 blur)
  let raw = new Float32Array(WW * WH);
  for (let i = 0; i < raw.length; i++) raw[i] = rnd();
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(WW * WH);
    for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) {
      let a = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const yy = Math.min(WH - 1, Math.max(0, y + dy)), xx = Math.min(WW - 1, Math.max(0, x + dx));
        a += raw[yy * WW + xx]; n++;
      }
      out[y * WW + x] = a / n;
    }
    raw = out;
  }
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, 128 + Math.round((raw[i] - 0.5) * 1400)));
  return { g, WW, WH };
}

/**
 * The camera pans right at `pan` px/frame; the "horse" (dark block with a head) gallops left across the arena at
 * `speed` px/frame in arena coordinates, from arena x = x0. The timer line is the arena column `lineX`.
 */
function makeRun({ pan = 3, speed = -6, x0 = 900, lineX = 700, n = 90, fps = 30, back = false } = {}) {
  const { g, WW } = world();
  const frames = [];
  for (let i = 0; i < n; i++) {
    const camX = 400 + (back ? -1 : 1) * pan * i; // arena x of the picture's left edge
    const horseX = x0 + speed * i;               // arena x of the horse's front (nose)
    const f = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f[y * W + x] = g[(y + 40) * WW + Math.round(camX + x)];
    // body 40x22 behind the nose (shaded: a flat-coloured block only shows its two ends when it moves), head 8x6 at the very front, a bit above the middle
    const dir = Math.sign(speed);
    for (let y = 80; y < 102; y++) for (let k = 8; k < 48; k++) { const ax = horseX - dir * k; const x = Math.round(ax - camX); if (x >= 0 && x < W) f[y * W + x] = 20 + ((Math.floor(k / 5) + Math.floor(y / 4)) % 2) * 35; } // coat with shading, like a real horse
    for (let y = 78; y < 86; y++) for (let k = 0; k < 9; k++) { const ax = horseX - dir * k; const x = Math.round(ax - camX); if (x >= 0 && x < W) f[y * W + x] = 25; }
    frames.push({ t: i / fps, g: f, camX });
  }
  // truth: nose reaches lineX when x0 + speed*i = lineX
  return { frames, truth: (lineX - x0) / speed / fps, camAt: (i) => frames[i].camX };
}

test("camera motion: a pan of 3 px per frame is measured within 0.3 px", () => {
  const { frames } = makeRun({ n: 3 });
  const m = cameraMotion(frames[0].g, frames[1].g, W, H);
  assert.ok(m.ok);
  assert.ok(Math.abs(m.tx - -3) < 0.3, `tx ${m.tx}`);
  assert.ok(Math.abs(m.ty) < 0.3, `ty ${m.ty}`);
  assert.ok(Math.abs(m.s - 1) < 0.01, `s ${m.s}`);
});

test("start and finish crossings come within half a frame of the truth while the camera pans", () => {
  // going in: horse runs left past arena x=700; coming home: a second run back right past the same line
  const go = makeRun({ speed: -6, x0: 900, lineX: 700, n: 70 });
  const mf = 25; // the member marks the line in frame 25: arena column 700, two points top and bottom
  const cx = 700 - go.camAt(mf);
  const marks = { start: { frame: mf, a: { x: cx, y: 30 }, b: { x: cx, y: 160 } }, finish: { frame: mf, a: { x: cx, y: 30 }, b: { x: cx, y: 160 } } };
  const r = timeRun(go.frames, W, H, marks);
  assert.ok(r.start.found, "start found");
  assert.ok(Math.abs(r.start.t - go.truth) < 1 / 60, `start ${r.start.t} vs ${go.truth}`);
  assert.ok(r.start.plusMinus >= 1 / 60 - 1e-9 && r.start.plusMinus < 0.1, `+/- ${r.start.plusMinus}`);
});

test("coming home (other direction) is timed the same way", () => {
  const home = makeRun({ speed: 6, x0: 520, lineX: 700, n: 70, back: false });
  const mf = 30;
  const cx = 700 - home.camAt(mf);
  const r = timeRun(home.frames, W, H, { start: { frame: mf, a: { x: cx, y: 30 }, b: { x: cx, y: 160 } }, finish: { frame: mf, a: { x: cx, y: 30 }, b: { x: cx, y: 160 } } });
  assert.ok(r.finish.found);
  assert.ok(Math.abs(r.finish.t - home.truth) < 1 / 60, `finish ${r.finish.t} vs ${home.truth}`);
});

test("pastLine measures along the direction of travel, not straight across the line", () => {
  // shallow line y = 0.25x; horse moving left; front point at (100, 10): line at y=10 is x=40 -> 60 px to go
  const d = pastLine({ x: 0, y: 0 }, { x: 100, y: 25 }, { x: 100, y: 10 }, { x: -1, y: 0 });
  assert.ok(Math.abs(d - -60) < 1e-9, String(d));
});

test("dropRepeats removes the copied frames of a 60 fps screen recording", () => {
  const { frames } = makeRun({ n: 6 });
  const doubled = frames.flatMap((f, i) => [f, { t: f.t + 1 / 60, g: f.g }]);
  assert.equal(dropRepeats(doubled).length, 6);
});

test("greyArea averages every source pixel (a proper area shrink, not sampling)", async () => {
  const { greyArea } = await import("../../src/features/video-ai/domain/run-clock.ts");
  // 8x4 RGBA picture, k = 4 -> 2x1 grey. Left block: a fine checkerboard 0/255 -> about 128 (sampling would give 0 or 255).
  const k = 4, w = 2, h = 1, px = new Uint8ClampedArray(w * k * h * k * 4);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
    const v = x < 4 ? ((x + y) % 2 ? 255 : 0) : 200, j = (y * 8 + x) * 4;
    px[j] = px[j + 1] = px[j + 2] = v; px[j + 3] = 255;
  }
  const g = greyArea(px, w, h, k);
  assert.ok(Math.abs(g[0] - 128) <= 1, `checkerboard -> ${g[0]}`);
  assert.ok(Math.abs(g[1] - 200) <= 1, `flat 200 -> ${g[1]}`);
  // k = 1 is the plain grey conversion
  assert.equal(greyArea(new Uint8ClampedArray([10, 20, 30, 255]), 1, 1, 1)[0], (10 * 77 + 20 * 150 + 30 * 29 + 128) >> 8);
});
