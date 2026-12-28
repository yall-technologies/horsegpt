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

// Odd files. An edit is made to the finished file, in the same number of letters so every place in it still holds.
const edited = (bytes, from, to) => {
  if (!from) return bytes;
  const src = Buffer.from(bytes).toString("latin1");
  assert.ok(src.includes(from) && to.length === from.length);
  return new Uint8Array(Buffer.from(src.replace(from, to), "latin1"));
};
const unlisted = (text) => `BT /F7 12 Tf 72 600 Td ${text} ET`;
const noFont = (body) => stream(body, "/Type /XObject /Subtype /Form /BBox [0 0 200 20] /Resources << >> ");
const letterByLetter = `BT /F1 12 Tf 72 600 Td ${[..."POSITIVE"].map((c) => `(${c}) Tj`).join(" 9 0 Td ")} ET`;
READ.push(
  ["a line in a font the page doesn't list", [top + unlisted("(Result: POSITIVE) Tj")]],
  ["a packed line in a font the page doesn't list", [flate(top + unlisted("(Result: POSITIVE) Tj"))]],
  ["a line written in number codes", [`${top}BT /F1 12 Tf 72 600 Td <504F534954495645> Tj ET`]],
  ["a line written in number codes, in a font the page doesn't list", [top + unlisted("<504F534954495645> Tj")]],
  ["a stamp whose font isn't listed", [top], { before: [noFont("BT /F9 12 Tf 2 4 Td (POSITIVE) Tj ET"), "<< /Type /Annot /Subtype /Stamp /Rect [72 580 272 600] /F 4 /AP << /N 4 0 R >> >>"], notes: "5 0 R" }],
  ["a form box whose font isn't listed", [top], { before: [noFont("/Tx BMC BT /F9 12 Tf 2 4 Td (POSITIVE) Tj ET EMC"), box("/FT /Tx /T (result) /DA (/F9 12 Tf) /AP << /N 4 0 R >>")], notes: "5 0 R", form: "5 0 R" }],
  ["words drawn on a link", [top], { before: [typed, "<< /Type /Annot /Subtype /Link /Rect [72 580 272 600] /F 4 /AP << /N 4 0 R >> >>"], notes: "5 0 R" }],
  ["words past the page's edge", [`${top}BT /F1 12 Tf 72 2600 Td (POSITIVE) Tj ET`]],
  ["a page whose settings look like a font's", [stream(top + result, "/Length1 5 ")]],
  ["a line shared by three streams", [[`${top}BT /F1 12 Tf 72 600 Td`, "(POSITIVE)", "Tj ET"]]],
);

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

for (const [fontName, font] of FONTS) test(`every letter of a word drawn letter by letter comes back (${fontName})`, async () => {
  for (const [where, settings] of SETTINGS) {
    const got = await pdfWords(pdf([top + letterByLetter], { font }), settings);
    assert.equal(got.incomplete, undefined, where);
    assert.match(squash(got.text), /POSITIVE/, where);
  }
});

// Files the full reader can't show whole, though it says nothing about it. The quick reader reads the plain ones itself.
const PATTERN = "/Type /Pattern /PatternType 1 /PaintType 1 /TilingType 1 /BBox [0 0 200 20] /XStep 200 /YStep 20 /Resources << /Font << /F1 3 0 R >> >> ";
const NOT_SHOWN = [
  ["a page the page count leaves out", [flate(top), flate(top + result)], {}, ["/Count 2", "/Count 1"]],
  ["words inside a repeating pattern", [`${top}/Pattern cs /P1 scn 0 0 200 20 re f`], { before: [stream("BT /F1 12 Tf 2 4 Td (POSITIVE) Tj ET", PATTERN)], drawings: ">> /Pattern << /P1 4 0 R" }, []],
];

for (const [name, pages, extra, [from, to]] of NOT_SHOWN) for (const [fontName, font] of FONTS) {
  test(`never hands on a part: ${name} (${fontName})`, async () => {
    for (const [where, settings] of SETTINGS) {
      const got = await pdfWords(edited(pdf(pages, { ...extra, font }), from, to), settings);
      if (font === PLAIN_FONT) assert.match(got.text, /POSITIVE/, where);
      else assert.deepEqual([got.incomplete, got.text], [true, ""], where);
    }
  });
}

for (const [fontName, font] of FONTS) test(`a file saved again gives the newest words only (${fontName})`, async () => {
  const pending = show("(Pending) Tj");
  const first = Buffer.from(pdf([top + pending], { font })).toString("latin1");
  const [, number] = /(\d+) 0 obj\n<< \/Length \d+ >>/.exec(first);
  const content = top + result;
  const added = `${number} 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`;
  const [, before] = /startxref\n(\d+)/.exec(first);
  const again = `${first}${added}xref\n${number} 1\n${String(first.length).padStart(10, "0")} 00000 n \n`
    + `trailer\n<< /Size ${Number(number) + 2} /Root 1 0 R /Prev ${before} >>\nstartxref\n${first.length + added.length}\n%%EOF\n`;
  const got = await pdfWords(new Uint8Array(Buffer.from(again, "latin1")), { maxChars: 20_000, enough: 120 });
  assert.equal(got.incomplete, undefined);
  assert.match(got.text, /POSITIVE/);
  assert.doesNotMatch(got.text, /Pending/);
});

// A tick is a mark, not a word: the rest of the form is read, and the answer says that boxes are ticked.
const choices = top + show("(Drawn on 11/02/2026) Tj", "(Negative) Tj", "(Positive) Tj");
const mark = drawing("0 0 10 10 re f");
const TICKS = [
  ["a ticked box", { before: [box("/FT /Btn /T (pos) /V /Yes /AS /Yes /AP << /N << /Yes 5 0 R >> >>"), mark], notes: "4 0 R", form: "4 0 R" }, true],
  ["a ticked round button", { before: [box("/FT /Btn /Ff 32768 /T (pos) /V /Yes /AS /Yes /AP << /N << /Yes 5 0 R >> >>"), mark], notes: "4 0 R", form: "4 0 R" }, true],
  ["a box ticked in its look only", { before: [box("/FT /Btn /T (pos) /AS /Yes /AP << /N << /Yes 5 0 R >> >>"), mark], notes: "4 0 R", form: "4 0 R" }, true],
  ["a box that isn't ticked", { before: [box("/FT /Btn /T (pos) /V /Off /AS /Off /AP << /N << /Yes 5 0 R >> >>"), mark], notes: "4 0 R", form: "4 0 R" }, undefined],
];
for (const [name, extra, ticked] of TICKS) for (const [fontName, font] of FONTS) {
  test(`the words come back, with a word about ticks: ${name} (${fontName})`, async () => {
    for (const [where, settings] of SETTINGS) {
      const got = await pdfWords(pdf([choices], { ...extra, font }), settings);
      assert.deepEqual([got.incomplete, got.ticked], [undefined, ticked], where);
      for (const words of ["11/02/2026", "Negative", "Positive"]) assert.ok(got.text.includes(words), `${where}: ${words}`);
    }
  });
}

test("words kept in packed objects send the file to the full reader", async () => {
  const objects = "9 0 << /Type /Annot /Subtype /FreeText /Contents (POSITIVE) >>";
  const packed = stream(deflateSync(Buffer.from(objects)), "/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode ");
  const { pdfText } = await import("../../src/features/uploads-documents/services/pdf-text.ts");
  assert.equal(pdfText(pdf([top], { before: [packed] })).trust, "check");
});
