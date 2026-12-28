// Drawing on a paused picture: what is kept, and where a tap lands when the picture is zoomed or flipped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clampPan, degreesAt, parseDrawing, toPicture } from "../../src/features/video-ai/domain/drawing.ts";

test("each tool keeps the points it needs", () => {
  const d = parseDrawing(JSON.stringify({ strokes: [
    { t: "line", pts: [[0.1, 0.1], [0.2, 0.2], [0.3, 0.3]] },
    { t: "angle", pts: [[0.1, 0.1], [0.2, 0.2], [0.3, 0.1]] },
    { t: "circle", pts: [[0.5, 0.5], [0.6, 0.5]] },
    { t: "angle", pts: [[0.1, 0.1], [0.2, 0.2]] },
    { t: "brush", pts: [[0.1, 0.1], [0.2, 0.2]] },
  ] }));
  assert.deepEqual(d.strokes.map((s) => [s.t, s.pts.length]), [["line", 2], ["angle", 3], ["circle", 2]]);
  assert.equal(parseDrawing("not a drawing"), null);
  assert.equal(degreesAt([[0.5, 0.2], [0.5, 0.5], [0.8, 0.5]], 1), 90);
});

test("a tap lands on the same spot zoomed, moved or flipped", () => {
  // A 400 by 200 frame at 2x, moved so the zoomed picture starts at -100, -50.
  const box = { left: -100, top: -50, width: 800, height: 400 };
  assert.deepEqual(toPicture(100, 50, box, false), [0.25, 0.25]);
  assert.deepEqual(toPicture(100, 50, box, true), [0.75, 0.25]);
  assert.deepEqual(toPicture(-500, 900, box, false), [0, 1]);
});

test("a zoomed picture never moves past its edge", () => {
  assert.deepEqual(clampPan({ x: 2, y: -2 }, 3), { x: 1, y: -1 });
  assert.deepEqual(clampPan({ x: 0.3, y: 0.3 }, 1), { x: 0, y: 0 });
});
