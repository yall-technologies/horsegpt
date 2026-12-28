// The drawing of a pattern (video-ai domain/pattern-map.ts): to scale, line at the bottom, one leg more than turns.
import test from "node:test";
import assert from "node:assert/strict";
import { patternDrawing, legTone, MAP_WIDTH, EVEN_MS } from "../../src/features/video-ai/domain/pattern-map.ts";

const size = { key: "standard", name: "Standard", turns: [[45, 60], [-45, 60], [0, 154.87]] };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("draws the line at the bottom and the far turn at the top, inside the picture", () => {
  const d = patternDrawing(size);
  assert.equal(d.width, MAP_WIDTH);
  assert.equal(d.turns.length, 3);
  assert.equal(d.legs.length, 4);
  assert.ok(d.turns.every((t) => t.y < d.line.y && t.x > 0 && t.x < d.width && t.y > 0 && t.y < d.height));
  assert.ok(d.turns[2].y < d.turns[0].y);
  assert.ok(d.turns[0].x > d.turns[1].x, "barrel 1 is on the right");
  close(d.line.x1 + d.line.x2, 2 * d.turns[2].x);
});

test("keeps the same scale across and up", () => {
  const d = patternDrawing(size);
  const across = (d.turns[0].x - d.turns[1].x) / 90;
  const up = (d.line.y - d.turns[0].y) / 60;
  close(across, up);
});

test("legs start and end on the line and join the turns", () => {
  const d = patternDrawing(size);
  assert.deepEqual(d.legs[0].from, d.legs[3].to);
  assert.deepEqual(d.legs[0].to, d.legs[1].from);
  close(d.legs[0].mid.x, (d.legs[0].from.x + d.legs[0].to.x) / 2);
});

test("pocket circles are to scale and only where measured", () => {
  const d = patternDrawing(size, [{ turn: 2, pocket_ft: 6 }]);
  assert.equal(d.turns[0].pocketR, null);
  close(d.turns[1].pocketR, 6 * ((d.turns[0].x - d.turns[1].x) / 90));
});

test("a straight line of turns still draws, and no turns means no drawing", () => {
  const d = patternDrawing({ key: "s", name: "Poles", turns: [[0, 21], [0, 42]] });
  assert.ok(Number.isFinite(d.height) && d.turns.every((t) => Number.isFinite(t.x)));
  assert.equal(patternDrawing({ key: "any", name: "Any", turns: [] }), null);
  assert.equal(patternDrawing(null), null);
});

test("leg tone", () => {
  assert.equal(legTone(null), "none");
  assert.equal(legTone(EVEN_MS), "lost");
  assert.equal(legTone(-EVEN_MS), "gained");
  assert.equal(legTone(1), "even");
});
