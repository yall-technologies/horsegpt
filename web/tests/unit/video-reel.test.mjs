// Math for clips of runs (video-ai domain/reel.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { addSpot, bestOf, blurAt, clipRange, clipType, clockAt, coverCrop, toClip, toSource } from "../../src/features/video-ai/domain/reel.ts";

test("a timed run is cut 1.5 s around it, an untimed one is used whole", () => {
  assert.deepEqual(clipRange(3000, 20000), { fromMs: 1500, toMs: 21500 });
  assert.deepEqual(clipRange(500, 20000), { fromMs: 0, toMs: 21500 });
  assert.deepEqual(clipRange(null, 20000), { fromMs: 0, toMs: null });
});

test("the crop fills the shape and the position slides it across", () => {
  const left = coverCrop(1920, 1080, 1080, 1920, 0), right = coverCrop(1920, 1080, 1080, 1920, 1);
  assert.equal(left.sx, 0);
  assert.ok(Math.abs(right.sx + right.sw - 1920) < 1e-9);
  assert.ok(Math.abs(left.sw / left.sh - 1080 / 1920) < 1e-9);
});

test("a tap on the clip and back lands on the same spot", () => {
  const crop = coverCrop(1920, 1080, 1080, 1920, 0.3);
  const onVideo = toSource({ x: 0.25, y: 0.75 }, crop, 1920, 1080);
  const back = toClip(onVideo, crop, 1920, 1080, 1080, 1920);
  assert.ok(Math.abs(back.x - 270) < 1e-6 && Math.abs(back.y - 1440) < 1e-6);
});

test("the blur follows straight lines between taps and holds outside them", () => {
  let spots = addSpot([], { atMs: 2000, x: 0.6, y: 0.4 });
  spots = addSpot(spots, { atMs: 1000, x: 0.2, y: 0.2 });
  assert.deepEqual(blurAt(spots, 0), { x: 0.2, y: 0.2 });
  const mid = blurAt(spots, 1500);
  assert.ok(Math.abs(mid.x - 0.4) < 1e-9 && Math.abs(mid.y - 0.3) < 1e-9);
  assert.deepEqual(blurAt(spots, 9000), { x: 0.6, y: 0.4 });
  assert.equal(blurAt([], 1000), null);
  assert.equal(addSpot(spots, { atMs: 1050, x: 0.9, y: 0.9 }).length, 2);
});

test("the clock stops at the run's time", () => {
  assert.equal(clockAt(1000, 2000, 19000), 0);
  assert.equal(clockAt(25000, 2000, 19000), 17000);
  assert.equal(clockAt(5000, null, 19000), null);
});

test("the best time uses the official time and only one pattern", () => {
  const runs = [{ pattern: "barrels", official_ms: null, video_ms: 17400 }, { pattern: "barrels", official_ms: 17300, video_ms: 17350 }];
  assert.deepEqual(bestOf(runs), { run: runs[1], ms: 17300, official: true });
  assert.equal(bestOf([...runs, { pattern: "poles", official_ms: 21000, video_ms: null }]), null);
});

test("mp4 when the phone can make it, webm otherwise", () => {
  assert.equal(clipType(() => true).ext, "mp4");
  assert.equal(clipType((t) => t.startsWith("video/webm")).ext, "webm");
  assert.equal(clipType(() => false), null);
});
