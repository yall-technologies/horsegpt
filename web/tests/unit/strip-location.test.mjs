// The place a photo was taken never reaches storage, in every format a phone sends; which way up it goes is kept.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { stripLocation, withoutLocation } from "../../src/core/photos/strip-location.ts";
import { orientationOf } from "../../src/core/photos/tiff.ts";

const text = (s) => Buffer.from(s, "latin1");
const u32 = (n, le) => { const b = Buffer.alloc(4); if (le) b.writeUInt32LE(n); else b.writeUInt32BE(n); return b; };
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const entry = (tag, type, count, value) => Buffer.concat([u16(tag), u16(type), u32(count), value]);
const SECRET = 3312455;
const has = (bytes, part) => Buffer.from(bytes).includes(part);
// Turned on its side (6), with a latitude held outside the list, as phones write it.
const exif = Buffer.concat([
  text("MM\0*"), u32(8), u16(2), entry(0x0112, 3, 1, Buffer.concat([u16(6), u16(0)])), entry(0x8825, 4, 1, u32(38)), u32(0),
  u16(2), entry(1, 2, 2, text("N\0\0\0")), entry(2, 5, 1, u32(68)), u32(0), u32(SECRET), u32(100000),
]);
const xmp = text('<x:xmpmeta><rdf exif:GPSLatitude="33,12.45N" dc:title="Dusty"/><photoshop:City>Weatherford</photoshop:City></x:xmpmeta>');
const secret = u32(SECRET);

const app1 = (body) => Buffer.concat([Buffer.from([0xff, 0xe1]), u16(body.length + 2), body]);
const jpeg = (tail = Buffer.alloc(0)) => Buffer.concat([Buffer.from([0xff, 0xd8]), app1(Buffer.concat([text("Exif\0\0"), exif])),
  app1(Buffer.concat([text("http://ns.adobe.com/xap/1.0/\0"), xmp])), Buffer.from([0xff, 0xda, 0, 2]), text("PICTURE"), Buffer.from([0xff, 0xd9]), tail]);
const chunk = (name, body) => Buffer.concat([text(name), u32(body.length, true), body, Buffer.alloc(body.length % 2)]);
const webpBody = Buffer.concat([text("WEBP"), chunk("VP8X", Buffer.from([0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0])), chunk("VP8 ", text("PICTURE")), chunk("EXIF", exif), chunk("XMP ", xmp)]);
const webp = Buffer.concat([text("RIFF"), u32(webpBody.length, true), webpBody]);
const frame = (name, body) => Buffer.concat([u32(body.length), text(name), body, u32(0)]);
const png = Buffer.concat([text("\x89PNG\r\n\x1a\n"), frame("IHDR", Buffer.alloc(13)), frame("eXIf", exif),
  frame("iTXt", Buffer.concat([text("XML:com.adobe.xmp\0\0\0\0\0"), xmp])), frame("tEXt", text("Title\0Dusty")), frame("IDAT", text("PICTURE")), frame("IEND", Buffer.alloc(0))]);
const heic = Buffer.concat([u32(24), text("ftypheic\0\0\0\0mif1heic"), text("....Exif\0\0"), exif, xmp, text("PICTURE")]);

for (const [name, file] of Object.entries({ jpeg: jpeg(), webp, png, heic })) {
  test(`${name}: the place is gone and the picture stays`, () => {
    assert.ok(has(file, secret) && has(file, "33,12.45N") && has(file, "Weatherford"), "the sample must hold a place first");
    const out = stripLocation(new Uint8Array(file));
    assert.equal(out.stripped, true);
    assert.ok(!has(out.bytes, secret) && !has(out.bytes, "33,12.45N") && !has(out.bytes, "Weatherford"));
    assert.ok(has(out.bytes, "PICTURE"));
    assert.equal(stripLocation(out.bytes).bytes.length, out.bytes.length);
  });
}

test("a sideways photo stays the right way up", () => {
  const j = Buffer.from(stripLocation(new Uint8Array(jpeg())).bytes);
  assert.equal(orientationOf(new Uint8Array(j.subarray(j.indexOf("Exif\0\0") + 6))), 6);
  const w = Buffer.from(stripLocation(new Uint8Array(webp)).bytes);
  assert.equal(orientationOf(new Uint8Array(w.subarray(w.indexOf("EXIF") + 8))), 6);
  assert.equal(w.readUInt32LE(4), w.length - 8);
  assert.equal(w[20], 0x08);
});

test("a second picture tucked behind the first loses its place too", () => {
  assert.equal(has(stripLocation(new Uint8Array(jpeg(jpeg()))).bytes, secret), false);
});

test("a full-size photo is cleaned, not refused", () => {
  const big = Buffer.concat([jpeg(), Buffer.alloc(6_000_000, 7)]);
  assert.equal(stripLocation(new Uint8Array(big)).stripped, true);
});

test("a video's recorded place becomes zeros", () => {
  const mov = Buffer.concat([u32(20), text("ftypqt  \0\0\0\0qt  "), text("....moov....\xa9xyz\0\x12\x15\xc7+32.7592-097.7972+280.0/")]);
  const out = stripLocation(new Uint8Array(mov));
  assert.ok(out.stripped && has(out.bytes, "+00.0000-000.0000+000.0/"));
});

test("damaged and other files come back as they were", () => {
  for (const file of [text(""), text("%PDF-1.7 hello"), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])]), jpeg().subarray(0, 40), webp.subarray(0, 60), png.subarray(0, 50)]) {
    assert.ok(stripLocation(new Uint8Array(file)).bytes.length <= file.length + 40);
  }
  assert.deepEqual(Buffer.from(stripLocation(new Uint8Array(text("%PDF-1.7 hello"))).bytes), text("%PDF-1.7 hello"));
});

test("a picked file keeps its name and type", async () => {
  const out = await withoutLocation(new File([jpeg()], "dusty.jpg", { type: "image/jpeg" }));
  assert.equal(out.name + out.type, "dusty.jpgimage/jpeg");
  assert.equal(has(new Uint8Array(await out.arrayBuffer()), secret), false);
});

test("every place that sends a file to storage takes the location out first", () => {
  const web = new URL("../../", import.meta.url);
  const senders = ["app", "components", "lib", "src"].flatMap((top) => readdirSync(new URL(top, web), { recursive: true }).map((f) => `${top}/${f}`))
    .filter((f) => /\.tsx?$/.test(f)).flatMap((f) => [...readFileSync(new URL(f, web), "utf8")
      .matchAll(/\.from\([^)]*\)\s*\.upload\(([^;]*?)\{ contentType/g)].map((m) => [f, m[1]]));
  assert.ok(senders.length >= 20, `only ${senders.length} found`);
  // A spreadsheet of care dates is made by the app itself, not picked from a phone.
  const missed = senders.filter(([, sent]) => !/withoutLocation\(|stripLocation\(|new TextEncoder\(\)/.test(sent)).map(([f]) => f);
  assert.deepEqual(missed.sort(), ["src/features/uploads-documents/components/uploads/upload-session.tsx", "src/features/uploads-documents/services/store-file.ts"]);
  for (const f of missed) assert.match(readFileSync(new URL(f, web), "utf8"), /(?:f|bytes) = (?:await withoutLocation|stripExifGps)\(/, f);
});
