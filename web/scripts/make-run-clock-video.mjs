// Makes tests/fixtures/run-clock-synthetic.mp4: a panning camera, a shaded "horse" that crosses arena x=700
// going left at frame 25 (0.8333 s) and comes back right across it at frame 125 (4.1667 s). Truth: 3.333 s.
import { spawnSync } from "node:child_process";
const W = 640, H = 360, N = 150, WW = 3000, WH = 520;
let s = 11;
const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let raw = new Float32Array(WW * WH); for (let i = 0; i < raw.length; i++) raw[i] = rnd();
for (let pass = 0; pass < 2; pass++) { const o = new Float32Array(WW * WH); for (let y = 0; y < WH; y++) for (let x = 0; x < WW; x++) { let a = 0, n = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = Math.min(WH - 1, Math.max(0, y + dy)), xx = Math.min(WW - 1, Math.max(0, x + dx)); a += raw[yy * WW + xx]; n++; } o[y * WW + x] = a / n; } raw = o; }
const g = new Uint8Array(WW * WH); for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, 140 + Math.round((raw[i] - 0.5) * 1800)));
const buf = Buffer.alloc(W * H * 3 * N);
for (let i = 0; i < N; i++) {
  const camX = 200 + 2 * i;
  const goingLeft = i < 75;
  const nose = goingLeft ? 1000 - 12 * i : 100 + 12 * (i - 75);
  const dir = goingLeft ? -1 : 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = g[(y + 80) * WW + camX + x];
    const k = (x + camX - nose) * -dir; // distance behind the nose
    if (y >= 170 && y < 215 && k >= 16 && k < 96) v = 25 + ((Math.floor(k / 10) + Math.floor(y / 8)) % 2) * 60;
    if (y >= 168 && y < 188 && k >= 0 && k < 18) v = 20; // head and nose, about halfway up horse + rider
    if (y >= 120 && y < 170 && k >= 48 && k < 66) v = 35 + (Math.floor(y / 10) % 2) * 50; // rider
    if (y >= 215 && y < 255 && ((k >= 20 && k < 28) || (k >= 80 && k < 88))) v = 30;
    const o = (i * W * H + y * W + x) * 3; buf[o] = v; buf[o + 1] = Math.round(v * 0.85); buf[o + 2] = Math.round(v * 0.7);
  }
}
const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", "30", "-i", "-", "-c:v", "libvpx-vp9", "-b:v", "1200k", "-pix_fmt", "yuv420p", "-row-mt", "1", "-deadline", "good", "-cpu-used", "4", process.argv[2]], { input: buf, maxBuffer: 1 << 30 });
if (r.status) { console.error(r.stderr.toString()); process.exit(1); }
console.log("ok");
