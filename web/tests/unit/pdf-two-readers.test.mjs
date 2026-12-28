// The same made-up paper read by both readers behind uploads: the quick one (plain fonts) and the full one
// (fonts whose letters are mapped). Whichever reads it, every word on the paper comes back, or the answer says it
// is incomplete and carries no text. Every PDF here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { deflateSync } from "node:zlib";
import { flate, headed, pdf, PLAIN_FONT, show, stream } from "./pdf-maker.mjs";

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (spec.startsWith(".") && !/\.[a-z]+$/.test(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});
const { pdfWords } = await import("../../src/features/uploads-documents/services/pdf-words.ts");

const MAPPED_FONT = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [39 /quotesingle] >> >>";
const FONTS = [["quick reader's font", PLAIN_FONT], ["full reader's font", MAPPED_FONT]];
const SETTINGS = [["uploads", { maxChars: 1_500_000 }], ["Scan a Coggins", { maxChars: 20_000, enough: 120 }], ["flyers", {}]];

const squash = (t) => t.replace(/\s+/g, "");
const top = headed("")[0];
const result = show("(Result: POSITIVE) Tj");
const drawing = (body) => stream(body, "/Type /XObject /Subtype /Form /BBox [0 0 200 20] /Resources << /Font << /F1 3 0 R >> >> ");
const box = (rest) => `<< /Type /Annot /Subtype /Widget /Rect [72 580 272 600] /F 4 ${rest} >>`;
const typed = drawing("/Tx BMC BT /F1 12 Tf 2 4 Td (POSITIVE) Tj ET EMC");

function ascii85(data) {
  let out = "";
  for (let i = 0; i < data.length; i += 4) {
    const part = data.subarray(i, i + 4);
    let n = Buffer.concat([part, Buffer.alloc(4 - part.length)]).readUInt32BE();
    let five = "";
    for (let k = 0; k < 5; k++) { five = String.fromCharCode(33 + (n % 85)) + five; n = Math.floor(n / 85); }
    out += five.slice(0, part.length + 1);
  }
  return out;
}
const twoStep = (text, keep = 1) => {
  const packed = ascii85(deflateSync(Buffer.from(text, "latin1")));
  return stream(`${packed.slice(0, Math.floor(packed.length * keep))}~>`, "/Filter [/ASCII85Decode /FlateDecode] ");
};
const noChecksum = (text) => stream(deflateSync(Buffer.from(text, "latin1")).subarray(0, -4), "/Filter /FlateDecode ");

// Every word here has to come back.
const READ = [
  ["words typed into a form box", [top], { before: [typed, box("/FT /Tx /T (result) /V (POSITIVE) /DA (/F1 12 Tf) /AP << /N 4 0 R >>")], notes: "5 0 R", form: "5 0 R" }],
  ["a form box whose words aren't drawn yet", [top], { before: [box("/FT /Tx /T (result) /V (POSITIVE) /DA (/F1 12 Tf)")], notes: "4 0 R", form: "4 0 R" }],
  ["a note typed on top of the page", [top], { before: [typed, "<< /Type /Annot /Subtype /FreeText /Rect [72 580 272 600] /F 4 /Contents (POSITIVE) /DA (/F1 12 Tf) /AP << /N 4 0 R >> >>"], notes: "5 0 R" }],
  ["a stamp with words in it", [top], { before: [typed, "<< /Type /Annot /Subtype /Stamp /Rect [72 580 272 600] /F 4 /AP << /N 4 0 R >> >>"], notes: "5 0 R" }],
  ["a comment pinned to the page", [top], { before: ["<< /Type /Annot /Subtype /Text /Rect [72 580 92 600] /Contents (POSITIVE) >>"], notes: "4 0 R" }],
  ["a result on page 9", [...Array(8).fill(flate(top)), flate(top + result)]],
  ["a form with no box ticked", [top + result], { before: [box("/FT /Btn /T (neg) /V /Off /AS /Off")], notes: "4 0 R", form: "4 0 R" }],
  ["a line shared by two streams", [[`${top}BT /F1 12 Tf 72 600 Td (POSITIVE)`, "Tj ET"]]],
  ["a line shared by two streams, with a quote operator", [[`${top}BT /F1 12 Tf 14 TL 72 600 Td (Result:) Tj`, "(POSITIVE) ' ET"]]],
  ["a page packed in two steps", [twoStep(top + result)]],
  ["a packed page with only its checksum cut off", [noChecksum(top + result)]],
  ["a drawing whose font is named N", [`${top}/X1 Do`], { before: [stream("BT /N 12 Tf 72 600 Td (POSITIVE) Tj ET", "/Type /XObject /Subtype /Form /BBox [0 0 612 792] /Resources << /Font << /N 3 0 R >> >> ")], drawings: "/X1 4 0 R" }],
];

for (const [name, pages, extra] of READ) for (const [fontName, font] of FONTS) {
  test(`every word comes back: ${name} (${fontName})`, async () => {
    for (const [where, settings] of SETTINGS) {
      const got = await pdfWords(pdf(pages, { ...extra, font }), settings);
      assert.equal(got.incomplete, undefined, where);
      assert.ok(squash(got.text).includes(squash("Sample heading line 8 of a made up laboratory paper")), where);
      assert.equal(got.text.match(/POSITIVE/g)?.length, 1, where);
    }
  });
}

// Nobody can be sure of these, so no part of them is handed on.
const TOLD = [
  ["a ticked box", [top + show("(Negative) Tj", "(Positive) Tj")], { before: [box("/FT /Btn /T (pos) /V /Yes /AS /Yes /AP << /N << /Yes 5 0 R >> >>"), drawing("0 0 10 10 re f")], notes: "4 0 R", form: "4 0 R" }],
  ["a page packed in two steps and damaged", [top, twoStep(top + result, 0.7)]],
  ["more text than was asked for", Array(20).fill(top), {}, { maxChars: 5_000 }],
];

for (const [name, pages, extra, settings] of TOLD) for (const [fontName, font] of FONTS) {
  test(`says it is incomplete and gives no part: ${name} (${fontName})`, async () => {
    const got = await pdfWords(pdf(pages, { ...extra, font }), settings);
    assert.equal(got.incomplete, true);
    assert.equal(got.text, "");
  });
}

test("words kept in packed objects send the file to the full reader", async () => {
  const objects = "9 0 << /Type /Annot /Subtype /FreeText /Contents (POSITIVE) >>";
  const packed = stream(deflateSync(Buffer.from(objects)), "/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode ");
  const { pdfText } = await import("../../src/features/uploads-documents/services/pdf-text.ts");
  assert.equal(pdfText(pdf([top], { before: [packed] })).trust, "check");
});
