import test from "node:test";
import assert from "node:assert/strict";
import { guideSpots, handTiming, limitProblem, maxBytes, recorderType, saidGo, videoExt } from "../../src/features/video-ai/domain/capture.ts";

const MB = 1024 * 1024;

test("MP4, MOV and WebM are taken; the name counts only when there is no type", () => {
  assert.equal(videoExt("video/mp4", "a.bin"), "mp4");
  assert.equal(videoExt("video/quicktime", "a"), "mov");
  assert.equal(videoExt("video/webm;codecs=vp9", "a"), "webm");
  assert.equal(videoExt("", "Run.MOV"), "mov");
  assert.equal(videoExt("", "a.avi"), null);
  assert.equal(videoExt("video/x-msvideo", "a.mp4"), null);
});
test("limits: 0 means only the 500 MB of storage, and length is checked when known", () => {
  assert.equal(maxBytes(0), 500 * MB);
  assert.equal(maxBytes(100), 100 * MB);
  assert.equal(limitProblem(500 * MB), null);
  assert.match(limitProblem(101 * MB, { maxMb: 100 }), /over 100 MB/);
  assert.equal(limitProblem(1, { maxSeconds: 60 }), null);
  assert.equal(limitProblem(1, { maxSeconds: 60, seconds: 60.5 }), null);
  assert.match(limitProblem(1, { maxSeconds: 60, seconds: 90 }), /longer than 60 seconds/);
  assert.equal(limitProblem(1, { maxSeconds: 0, seconds: 9000 }), null);
});
test("MP4 is used to record when the phone can, WebM when not", () => {
  assert.equal(recorderType((t) => t.startsWith("video/mp4")), "video/mp4;codecs=avc1");
  assert.equal(recorderType((t) => t === "video/webm"), "video/webm");
  assert.equal(recorderType(() => false), null);
});
test("go is heard as its own word", () => {
  assert.equal(saidGo("ready go"), true);
  assert.equal(saidGo("Go!"), true);
  assert.equal(saidGo("good going"), false);
});
test("the guide puts far turns higher and nearer the middle", () => {
  const [right, left, far] = guideSpots([[45, 60], [-45, 60], [0, 154.87]]);
  assert.ok(right.x > 0.5 && left.x < 0.5);
  assert.equal(far.x, 0.5);
  assert.ok(far.y < right.y);
});
test("times marked by hand", () => {
  const t = handTiming(1, 18.342, 50);
  assert.equal(t.video_ms, 17342);
  assert.equal(t.plus_minus_ms, 28);
  assert.deepEqual(t.marks.map((m) => [m.spot, m.at_ms, m.how]), [["start", 1000, "hand"], ["finish", 18342, "hand"]]);
  assert.equal(handTiming(1, 2, null).plus_minus_ms, null);
  assert.equal(handTiming(5, 5, 30), null);
});
