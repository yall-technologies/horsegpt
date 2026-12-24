// Admin switches the app obeys (lib/switches-core.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { switchesFrom, isVideoFile } from "../../src/core/switches/switches-core.ts";

test("switches: missing rows = chat features on, billing flags off", () => {
  assert.deepEqual(switchesFrom([], []), { voice: true, camera: true, video: true, projects: true, memory: true, stopAi: false, pausePaidSignups: false, yearlyPlanFirst: false, phoneSignIn: true });
});
test("switches: rows turn features off and flags on", () => {
  const s = switchesFrom(
    [{ key: "voice", enabled: false }, { key: "camera", enabled: false }, { key: "video", enabled: true }, { key: "memory", enabled: false }],
    [{ key: "stop_ai", enabled: true }, { key: "pause_paid_signups", enabled: true }, { key: "promo_codes", enabled: true }]);
  assert.equal(s.voice, false); assert.equal(s.camera, false); assert.equal(s.video, true); assert.equal(s.memory, false);
  assert.equal(s.stopAi, true); assert.equal(s.pausePaidSignups, true);
});
test("switches: video files by type or name", () => {
  assert.equal(isVideoFile({ type: "video/quicktime", name: "a.MOV" }), true);
  assert.equal(isVideoFile({ type: "", name: "run.mp4" }), true);
  assert.equal(isVideoFile({ type: "image/jpeg", name: "a.jpg" }), false);
  assert.equal(isVideoFile({ name: "papers.pdf" }), false);
});
