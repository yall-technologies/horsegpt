// Messages W22-W23: photo sizes, trimmed playback, live-photo pairing and the piece reader the bubbles trust.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fitBox, trimFragment, pairLive, isMediaTab } from "../../src/features/messages/domain/media.ts";
import { isAttachment, storedPaths } from "../../src/features/messages/domain/attachment.ts";

test("fitBox keeps the shape and never makes a photo larger", () => {
  assert.deepEqual(fitBox(4000, 3000, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(fitBox(3000, 4000, 1600), { width: 1200, height: 1600 });
  assert.deepEqual(fitBox(800, 600, 1600), { width: 800, height: 600 });
});

test("trimFragment plays only the kept part", () => {
  assert.equal(trimFragment(), "");
  assert.equal(trimFragment(1500, 4000), "#t=1.5,4");
  assert.equal(trimFragment(2000), "#t=2");
  assert.equal(trimFragment(undefined, 3000), "#t=0,3");
});

test("pairLive pairs a still with its same-name clip and keeps every other file", () => {
  const f = (name, type) => ({ name, type });
  const still = f("IMG_1.HEIC", "image/heic");
  const clip = f("IMG_1.MOV", "video/quicktime");
  const other = f("ride.mp4", "video/mp4");
  const pdf = f("coggins.pdf", "application/pdf");
  assert.deepEqual(pairLive([still, clip, other, pdf]), [{ still, motion: clip }, { still: other }, { still: pdf }]);
});

test("isAttachment accepts the new kinds and fields, refuses bad shapes", () => {
  assert.ok(isAttachment({ kind: "video_note", path: "t/u/n.webm", seconds: 9 }));
  assert.ok(isAttachment({ kind: "photo", path: "t/u/p.jpg", quality: "hd", preview: "t/u/s.jpg", live: "t/u/l.mov", alt: "Bay mare" }));
  assert.ok(isAttachment({ kind: "sticker", path: "pack/hay.png", sticker: "1b4e28ba-2fa1-11d2-883f-0016d3cca427" }));
  assert.ok(!isAttachment({ kind: "photo", path: "t/u/p.jpg", quality: "ultra" }));
  assert.ok(!isAttachment({ kind: "photo", path: "t/u/p.jpg", alt: 7 }));
  assert.ok(!isAttachment({ kind: "gif", path: "t/u/g.gif" }));
  assert.ok(isMediaTab("links") && !isMediaTab("all"));
});

test("storedPaths lists the file, its small copy and clip; stickers live elsewhere", () => {
  assert.deepEqual(storedPaths({ kind: "photo", path: "a", preview: "b", live: "c" }), ["a", "b", "c"]);
  assert.deepEqual(storedPaths({ kind: "sticker", path: "pack/x.png", sticker: "id" }), []);
});
