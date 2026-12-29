// A scanned PDF has no words, and our reading models refuse PDF files, so its pages are shown to them as photos (services/pdf-pictures.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import "../fixtures/app-code.mjs";
import { cutUp, logoOnly, PHOTO, scanned } from "../fixtures/papers.mjs";

const { pdfPictures } = await import("@features/uploads-documents/services/pdf-pictures");
const { photoForReading } = await import("@features/uploads-documents/services/photo-for-reading");

test("each scanned page comes out as one whole, upright JPEG", async () => {
  for (const pages of [1, 4]) {
    const photos = await pdfPictures(await scanned(pages));
    assert.equal(photos.length, pages);
    const { format, width, height } = await sharp(photos[0]).metadata();
    assert.deepEqual([format, width, height], ["jpeg", 850, 1100]);
  }
});

test("a PDF that would show only part of the paper isn't read: pieces, a logo, too many pages, or no PDF at all", async () => {
  for (const [what, file] of Object.entries({ pieces: await cutUp(), logo: await logoOnly(), "five pages": await scanned(5), "not a PDF": Buffer.from("%PDF-1.4 nothing here"), empty: Buffer.from("") })) {
    assert.equal(await pdfPictures(new Uint8Array(file)), null, what);
  }
});

test("a photo that opens goes as it is, and one that doesn't is nothing", async () => {
  assert.equal(await photoForReading(PHOTO), PHOTO);
  assert.equal(await photoForReading(new Uint8Array(Buffer.from("not a photo"))), null);
});
