import { test } from "node:test";
import assert from "node:assert/strict";
import { stripExifGps, webpThumbPath } from "../../src/features/papertrail/domain/exif-strip.ts";

test("JPEG APP1 EXIF is stripped and thumb path is webp", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0x00, 0x00, 0xff, 0xd9]);
  const out = stripExifGps(jpeg);
  assert.equal(out.stripped, true);
  assert.equal(out.bytes.includes(0xe1), false);
  assert.equal(webpThumbPath("horse.jpg"), "horse.thumb.webp");
});
