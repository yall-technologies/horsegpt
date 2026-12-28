// Barrel entrance/exit math (video-ai domain/barrel-gates.ts). Real numbers checked on two real runs live in
// the PR; these pin the rules: front edge only, pair nearest the tap, gaps, decode of the detector output.
import test from "node:test";
import assert from "node:assert/strict";
import { decodeYolox, gatesFromRows, gatesWithSpread, steadyRows, pickHorse, GATE_PM_S, HORSE_CLASS } from "../../src/features/video-ai/domain/barrel-gates.ts";

const fps = 30;
// horse comes in moving right (right edge crosses at 0.8 s), turns, goes out moving left (left edge crosses at 1.933 s)
function turnRows() {
  const rows = [];
  for (let i = 0; i <= 3 * fps; i++) {
    const t = i / fps;
    let c;
    if (t < 1.55) c = -40 + (200 / 3) * (t - 0.5); // centre moves right
    else if (t < 1.8) c = 30; // the turn
    else c = 30 - 75 * (t - 1.8); // moves left
    rows.push({ i, t, L: c - 20, R: c + 20 });
  }
  return rows;
}

test("entrance = right edge going right, exit = left edge going left, turn = middle", () => {
  const g = gatesFromRows(turnRows(), 1.4);
  assert.equal(g.found, true);
  assert.ok(Math.abs(g.entrance.t - 0.8) < 0.02, `entrance ${g.entrance.t}`);
  assert.ok(Math.abs(g.exit.t - 1.9333) < 0.02, `exit ${g.exit.t}`);
  assert.ok(Math.abs(g.t - (g.entrance.t + g.exit.t) / 2) < 1e-9);
});

test("trailing-edge crossings are ignored", () => {
  // only the left edge goes up through the line while moving right: no front-edge crossing at all
  const rows = Array.from({ length: 30 }, (_, i) => ({ i, t: i / fps, L: -10 + i, R: 100 }));
  assert.equal(gatesFromRows(rows, 0.5).found, false);
});

test("a gap longer than half a second is not bridged", () => {
  const rows = [{ i: 0, t: 0, L: 10, R: 50 }, { i: 1, t: 0.03, L: 5, R: 45 }, { i: 30, t: 1.0, L: -30, R: 10 }];
  assert.equal(gatesFromRows(rows, 0.5).found, false);
});

test("decodeYolox reads a horse box from the grid and drops other classes", () => {
  const size = 32; const n = (32 / 8) ** 2 + (32 / 16) ** 2 + 1; const out = new Float32Array(n * 85);
  // cell (gx=1, gy=2) on stride 8: horse
  const k = 2 * 4 + 1; out[k * 85] = 0.5; out[k * 85 + 1] = 0.5; out[k * 85 + 2] = Math.log(2); out[k * 85 + 3] = Math.log(1); out[k * 85 + 4] = 0.9; out[k * 85 + 5 + HORSE_CLASS] = 0.8;
  // another cell: person only
  out[3 * 85 + 4] = 0.9; out[3 * 85 + 5] = 0.9;
  const b = decodeYolox(out, size);
  assert.equal(b.length, 1);
  assert.ok(Math.abs(b[0].x0 - 4) < 1e-6 && Math.abs(b[0].x1 - 20) < 1e-6, JSON.stringify(b[0]));
  assert.ok(Math.abs(b[0].score - 0.72) < 1e-6);
});

test("pickHorse follows the horse it had", () => {
  const a = { x0: 0, x1: 10, y0: 0, y1: 10, score: 0.9 }, b = { x0: 500, x1: 510, y0: 0, y1: 10, score: 0.5 };
  assert.equal(pickHorse([a, b], null, 1), a);
  assert.equal(pickHorse([a, b], 505, 1), b);
});

test("one wrong box (a spike) neither makes nor hides a crossing", () => {
  const rows = turnRows();
  const j = rows.findIndex((r) => r.t > 1.7); // mid-turn: one frame's box jumps far left past the line
  rows[j] = { ...rows[j], L: rows[j].L - 120 };
  assert.equal(steadyRows(rows)[j].L, (rows[j - 1].L + rows[j + 1].L) / 2);
  const g = gatesFromRows(rows, 1.4);
  assert.ok(Math.abs(g.entrance.t - 0.8) < 0.02 && Math.abs(g.exit.t - 1.9333) < 0.02, JSON.stringify(g));
});

test("the same pair whatever moment of the turn was tapped", () => {
  const rows = turnRows();
  const ts = [0.85, 1.2, 1.5, 1.9].map((tap) => gatesFromRows(rows, tap));
  for (const g of ts) assert.equal(g.entrance.t, ts[0].entrance.t), assert.equal(g.exit.t, ts[0].exit.t);
});

test("an extra crossing pair outside the tapped turn is not picked", () => {
  // a second, shorter in/out 1.0 s before: the tap falls inside the real turn, so the real turn wins
  const rows = turnRows().map((r) => (r.t > 0.1 && r.t < 0.6 ? { ...r, L: r.t < 0.35 ? -100 + 400 * (r.t - 0.1) : 0 - 400 * (r.t - 0.35), R: 300 } : r));
  const g = gatesFromRows(rows, 1.75);
  assert.ok(Math.abs(g.exit.t - 1.9333) < 0.02, JSON.stringify(g));
});

test("gatesWithSpread: ± is at least GATE_PM_S, and wider when the crossing hangs on a few pixels", () => {
  const sharp = gatesWithSpread(turnRows(), 1.4, 2);
  assert.equal(sharp.entrance.plusMinus, GATE_PM_S);
  // exit edge only just reaches the line and lingers there: shifting the spot 2 px moves it a lot
  const rows = turnRows().map((r) => (r.t >= 1.8 ? { ...r, L: Math.max(-0.5, 10 - 12 * (r.t - 1.8)) } : r));
  const g = gatesWithSpread(rows, 1.4, 2);
  assert.equal(g.found, true);
  assert.ok(g.exit.plusMinus > GATE_PM_S, JSON.stringify(g.exit));
});

test("an edge that only touches the line mid-turn is not the exit when a clear crossing follows", () => {
  // mid-turn the left edge dips to -1 px for one frame and comes back; the real exit is the clear crossing at ~1.933 s
  const rows = turnRows().map((r) => (Math.abs(r.t - 1.7) < 0.01 ? { ...r, L: -1 } : r.t > 1.6 && r.t < 1.8 ? { ...r, L: 3 } : r));
  const g = gatesFromRows(rows, 1.65);
  assert.ok(Math.abs(g.exit.t - 1.9333) < 0.02, JSON.stringify(g));
});

test("a touch is still used when it is the only way out", () => {
  // the horse turns toward the camera: its left edge reaches the line (0 px) and turns back, no clear crossing
  const rows = turnRows().map((r) => (r.t >= 1.8 ? { ...r, L: Math.abs(r.t - 2.0) * 50 } : r));
  const g = gatesFromRows(rows, 1.5);
  assert.equal(g.found, true);
  assert.ok(Math.abs(g.exit.t - 2.0) < 0.04, JSON.stringify(g));
});
