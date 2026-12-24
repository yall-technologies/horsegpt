// A photo's print stays close when the picture is saved again, and far from a different picture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { photoPrint, PRINT_GRID } from "../../src/features/marketplace/domain/photo-print.ts";

const SAME = 40;
const horse = readFileSync(new URL("../fixtures/horse-photo.jpg", import.meta.url));
const print = async (img) => photoPrint(new Uint8Array(await img.greyscale().resize(PRINT_GRID.width, PRINT_GRID.height, { fit: "fill" }).toColourspace("b-w").raw().toBuffer()));
const apart = (a, b) => [...a.bits].filter((c, i) => c !== b.bits[i]).length;

test("the same photo shrunk, squeezed, brightened or stamped is still the same photo", async () => {
  const first = await print(sharp(horse));
  assert.equal(first.bits.length, 256);
  const copies = {
    squeezed: await sharp(horse).jpeg({ quality: 40 }).toBuffer(),
    small: await sharp(horse).resize(400).jpeg().toBuffer(),
    bright: await sharp(horse).modulate({ brightness: 1.15 }).jpeg().toBuffer(),
    stamped: await sharp(horse).composite([{ input: { create: { width: 60, height: 20, channels: 3, background: "#fff" } }, gravity: "southeast" }]).jpeg().toBuffer(),
  };
  for (const [name, copy] of Object.entries(copies)) assert.ok(apart(first, await print(sharp(copy))) <= SAME, name);
});

test("a different picture is far away", async () => {
  const other = await print(sharp(horse).flop());
  assert.ok(apart(await print(sharp(horse)), other) > SAME * 2);
});

test("a blank picture is marked plain, and the wrong size is refused", async () => {
  const blank = await print(sharp({ create: { width: 300, height: 200, channels: 3, background: "#888" } }));
  assert.equal(blank.plain, true);
  assert.equal((await print(sharp(horse))).plain, false);
  assert.throws(() => photoPrint(new Uint8Array(4)));
});
