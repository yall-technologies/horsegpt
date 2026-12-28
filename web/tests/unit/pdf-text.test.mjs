// The quick PDF reader and the reader behind uploads (services/pdf-text.ts, services/pdf-words.ts).
// Every PDF here is made up. The point: a line is kept whole, or the reader says it couldn't read it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { deflateSync } from "node:zlib";

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (spec.startsWith(".") && !/\.[a-z]+$/.test(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});
const { pdfText } = await import("../../src/features/uploads-documents/services/pdf-text.ts");
const { pdfWords } = await import("../../src/features/uploads-documents/services/pdf-words.ts");

const stream = (body, extra = "") => {
  const data = Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1");
  return Buffer.concat([Buffer.from(`<< /Length ${data.length} ${extra}>>\nstream\n`), data, Buffer.from("\nendstream")]);
};
const flate = (text) => stream(deflateSync(Buffer.from(text, "latin1")), "/Filter /FlateDecode ");
const show = (...ops) => `BT /F1 12 Tf 72 720 Td ${ops.join(" 0 -16 Td ")} ET`;

/** A small, well-formed PDF: one page per content stream. `before` are extra objects written ahead of the pages. */
function pdf(contents, { before = [], font = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>" } = {}) {
  const objects = [];
  const add = (body) => objects.push(Buffer.isBuffer(body) ? body : Buffer.from(body, "latin1"));
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("");
  add(font);
  before.forEach(add);
  const kids = [];
  for (const c of contents) {
    add(Buffer.isBuffer(c) ? c : stream(c));
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length} 0 R >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`);
  let out = Buffer.from("%PDF-1.7\n", "latin1");
  const at = objects.map((body, i) => {
    const here = out.length;
    out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    return here;
  });
  const xref = out.length;
  const table = at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  return new Uint8Array(Buffer.concat([out, Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)]));
}

// A real paper has plenty of other words on it, so the reader doesn't go looking for a second opinion just
// because one line went missing. Every case here sits under a heading long enough for that.
const HEADING = Array.from({ length: 8 }, (_, i) => `Sample heading line ${i + 1} of a made up laboratory paper`);
const headed = (content) => [`BT /F1 8 Tf 72 780 Td ${HEADING.map((h) => `(${h}) Tj`).join(" 0 -9 Td ")} ET\n${content}`];
const oneLine = (t) => t.replace(/\s+/g, " ").trim();
const below = async (bytes) => oneLine((await pdfWords(bytes)).text).split("laboratory paper").pop().trim();
const quick = (bytes) => pdfText(bytes).text.replace(/\s+/g, " ").trim();
const hex = (s) => `<${Buffer.from(s, "latin1").toString("hex")}>`;

const WHOLE = [
  ["a result after a bracket that isn't escaped", show("(EIA test (AGID): Negative) Tj"), "EIA test (AGID): Negative"],
  ["brackets inside brackets", show("(Sample (barn (east)) result: Negative) Tj"), "Sample (barn (east)) result: Negative"],
  ["escaped brackets", show("(EIA test \\(AGID\\): Negative) Tj"), "EIA test (AGID): Negative"],
  ["a bracket in a list of pieces", show("[(Method (ELISA) ) -20 (result Negative)] TJ"), "Method (ELISA) result Negative"],
  ["a square bracket inside a piece", show("[(Sample [A] ) -20 (result Negative)] TJ"), "Sample [A] result Negative"],
  ["a line continued with a backslash", show("(Result: Neg\\\native) Tj"), "Result: Negative"],
  ["a line break inside a string", show("(Result:\nNegative) Tj"), "Result: Negative"],
  ["a whole string in hex", show(`${hex("Result: Negative")} Tj`), "Result: Negative"],
  ["a hex piece beside a plain one", show(`[(Result: ) ${hex("Negative")}] TJ`), "Result: Negative"],
  ["octal letters", show("(Result: \\116egative) Tj"), "Result: Negative"],
  ["the quote operators", `BT /F1 12 Tf 14 TL 72 720 Td (Result:) Tj (Negative) ' 0 0 (Sample) " ET`, "Result: Negative Sample"],
  ["a comment with a bracket", "BT /F1 12 Tf 72 720 Td % end )\n(Result: Negative) Tj ET", "Result: Negative"],
  ["marked content around the line", "/P << /MCID 0 >> BDC BT /F1 12 Tf 72 720 Td (Result: Negative) Tj ET EMC", "Result: Negative"],
];

for (const [name, content, line] of WHOLE) {
  test(`whole line: ${name}`, async () => {
    assert.equal(await below(pdf(headed(content))), line);
  });
}

test("a font object written ahead of the page doesn't hide the page", () => {
  const before = ["<< /Type /FontDescriptor /FontName /Sample /FontFile2 99 0 R >>"];
  assert.equal(quick(pdf([show("(Result: Negative) Tj")], { before })), "Result: Negative");
});

test("a compressed page reads the same", async () => {
  assert.equal(await below(pdf([flate(headed(show("(EIA test (AGID): Negative) Tj"))[0])])), "EIA test (AGID): Negative");
});

const BROKEN = [
  ["a closing bracket too many", show("(Result: Negative\\) earlier) pending) Tj")],
  ["a bracket never closed", show("(Result: Negative \\(pending confirmation) Tj", "(Signed (lab) Tj")],
  ["a hex string that isn't hex", show("(Result:) Tj <4eZ6> Tj")],
];

for (const [name, content] of BROKEN) {
  test(`says it couldn't read it, and gives no part: ${name}`, async () => {
    const got = await pdfWords(pdf([headed("")[0], content]));
    assert.equal(got.text, "");
    assert.equal(got.incomplete, true);
  });
}

test("says it couldn't read it when one page can't be unpacked", async () => {
  const bad = stream(Buffer.from("not packed data"), "/Filter /FlateDecode ");
  const got = await pdfWords(pdf([headed("")[0], bad]));
  assert.equal(got.text, "");
  assert.equal(got.incomplete, true);
});

test("a long file is cut between lines, never inside one", async () => {
  const bytes = pdf([show("(Result: Negative) Tj", "(Pending a second test) Tj")]);
  assert.equal((await pdfWords(bytes, { enough: 1, maxChars: 30 })).text, "Result: Negative");
});

test("a page with no words is empty, not unreadable", async () => {
  const got = await pdfWords(pdf(["q Q"]));
  assert.equal(got.text, "");
  assert.equal(got.incomplete, undefined);
});
